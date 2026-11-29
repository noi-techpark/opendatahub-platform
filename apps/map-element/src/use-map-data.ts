import { distributionLayers, labelIn } from '@opendatahub/catalog-ui'
import type {
  Dataset,
  DatasetSummary,
  Distribution,
  Language,
  LiveFeedSpec,
  Tool,
} from '@opendatahub/catalog-ui'
import type { MapLayerSpec } from 'opendatahub-vue-design/map'
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import type { Ref } from 'vue'
import {
  catalogClient,
  datasetIdOf,
  isDistributionId,
  liveCandidates,
  loadDataset,
  loadDistribution,
  loadRailDatasets,
  loadTools,
} from './catalog.ts'
import { maxLayers } from './options.ts'
import type { MapOptions } from './options.ts'

export interface RailRow {
  id: string
  title: string
  category: string
  color: string | undefined
  initial: string | undefined
  /** A row for a live feed, under its dataset or on its own. */
  live: boolean
  on: boolean
  children: RailRow[]
}

export type RailState = 'loading' | 'ready' | 'error'

interface Inputs {
  options: Ref<MapOptions>
  lang: Ref<Language>
  fetcher: Ref<typeof fetch>
  onError: (message: string) => void
}

/**
 * What the map shows and where it comes from: the datasets of the rail, the datasets and
 * distributions the options name, the live children of the datasets that are on, and the tools.
 * Everything is read from the catalog's public API; a read that fails leaves its row off the map
 * and tells the host, it never empties the others.
 */
export function useMapData({ options, lang, fetcher, onError }: Inputs) {
  const client = computed(() =>
    catalogClient(options.value.apiBase, fetcher.value),
  )
  const railDatasets = shallowRef<DatasetSummary[]>([])
  const railState = ref<RailState>('loading')
  const datasets = shallowRef(new Map<string, Dataset>())
  const distributions = shallowRef(new Map<string, Distribution>())
  const tools = shallowRef<Tool[]>([])
  const failed = ref<string[]>([])
  const active = ref<string[]>([])
  const refused = ref(false)
  let railAbort: AbortController | undefined
  const pending = new Set<string>()
  const lifetime = new AbortController()
  onBeforeUnmount(() => {
    railAbort?.abort()
    lifetime.abort()
  })

  function put<T>(map: Ref<Map<string, T>>, id: string, value: T) {
    map.value = new Map(map.value).set(id, value)
  }

  function fail(id: string, error: unknown) {
    if (lifetime.signal.aborted) return
    failed.value = [...new Set([...failed.value, id])]
    onError(String(error))
  }

  /** `quiet` is for a read that only decorates, such as the dataset of a live feed: its failure is no failed layer. */
  async function ensure(id: string, quiet = false) {
    if (pending.has(id)) return
    if (
      isDistributionId(id)
        ? distributions.value.has(id)
        : datasets.value.has(id)
    )
      return
    pending.add(id)
    try {
      if (isDistributionId(id)) {
        put(
          distributions,
          id,
          await loadDistribution(client.value, id, lifetime.signal),
        )
      } else {
        put(datasets, id, await loadDataset(client.value, id, lifetime.signal))
      }
      failed.value = failed.value.filter((entry) => entry !== id)
    } catch (error) {
      if (!quiet) fail(id, error)
    } finally {
      pending.delete(id)
    }
  }

  async function loadRail() {
    railAbort?.abort()
    railAbort = new AbortController()
    const { signal } = railAbort
    railState.value = 'loading'
    try {
      railDatasets.value = await loadRailDatasets(
        client.value,
        { category: options.value.category, lang: lang.value },
        signal,
      )
      railState.value = 'ready'
    } catch (error) {
      if (signal.aborted) return
      railState.value = 'error'
      onError(String(error))
    }
  }

  // Primitives, one source each: an edit of another option leaves the reads alone.
  watch(
    [() => options.value.apiBase, () => options.value.category, lang],
    () => void loadRail(),
    { immediate: true },
  )

  watch(
    [() => options.value.apiBase, fetcher],
    async () => {
      tools.value = await loadTools(client.value, lifetime.signal)
    },
    { immediate: true },
  )

  watch(
    () => options.value.layers.join('\n'),
    () => {
      active.value = [...options.value.layers].slice(0, maxLayers)
    },
    { immediate: true },
  )

  watch(
    active,
    (ids) => {
      for (const id of ids) {
        void ensure(id)
        if (isDistributionId(id)) void ensure(datasetIdOf(id), true)
      }
    },
    { immediate: true, deep: true },
  )

  const inRail = computed(
    () => new Set(railDatasets.value.map((dataset) => dataset.id)),
  )

  /** The rail's datasets first, as the person listed them, then what the options name that the rail does not. */
  const datasetInputs = computed<Array<Dataset | DatasetSummary>>(() => [
    ...railDatasets.value.map(
      (summary) => datasets.value.get(summary.id) ?? summary,
    ),
    ...[...datasets.value.values()].filter(
      (dataset) => !inRail.value.has(dataset.id) && dataset.preview,
    ),
  ])

  const built = computed(() =>
    distributionLayers(
      {
        datasets: datasetInputs.value,
        distributions: [...distributions.value.values()],
      },
      { lang: lang.value },
    ),
  )

  const datasetOf = (id: string): Dataset | DatasetSummary | undefined =>
    datasets.value.get(id) ?? railDatasets.value.find((item) => item.id === id)

  function categoryOf(layer: MapLayerSpec): string {
    const id = (layer.meta as { datasetId?: string } | undefined)?.datasetId
    return (id ? datasetOf(id)?.categories[0] : undefined) ?? ''
  }

  /**
   * The top level of the rail is a layer each, except a live feed of a dataset that has its own row:
   * that one stands under its dataset, where it was offered, whether the dataset is on or not.
   */
  const rows = computed<RailRow[]>(() => {
    const layers = built.value.layers
    const parents = new Set(
      layers.filter((layer) => !isDistributionId(layer.id)).map((l) => l.id),
    )
    const isLive = (id: string) =>
      built.value.live.some((feed) => feed.layerId === id)
    const childOf = (id: string) => isLive(id) && parents.has(datasetIdOf(id))
    const row = (layer: MapLayerSpec, children: RailRow[]): RailRow => ({
      id: layer.id,
      title: layer.title,
      category: categoryOf(layer),
      color: layer.color,
      initial: layer.initial,
      live: isLive(layer.id),
      on: active.value.includes(layer.id),
      children,
    })
    return layers
      .filter((layer) => !childOf(layer.id))
      .map((layer) => {
        const detail = datasets.value.get(layer.id)
        const known = new Map(layers.map((entry) => [entry.id, entry]))
        const candidates = [
          ...liveCandidates(detail?.distributions ?? []).map((item) => ({
            id: item.id,
            title: labelIn(item.title, lang.value) ?? item.id,
          })),
          ...layers
            .filter(
              (entry) =>
                childOf(entry.id) && datasetIdOf(entry.id) === layer.id,
            )
            .map((entry) => ({ id: entry.id, title: entry.title })),
        ]
        const seen = new Set<string>()
        const named = (layer.children ?? [])
          .filter((child) => active.value.includes(child.id))
          .map((child) => row(child, []))
        const children = candidates
          .filter((item) => !seen.has(item.id) && seen.add(item.id))
          .map((item) => {
            const spec = known.get(item.id)
            return spec
              ? row(spec, [])
              : {
                  id: item.id,
                  title: item.title,
                  category: '',
                  color: undefined,
                  initial: undefined,
                  live: true,
                  on: active.value.includes(item.id),
                  children: [],
                }
          })
        return row(layer, [
          ...children,
          ...(active.value.includes(layer.id) ? [] : named),
        ])
      })
  })

  /**
   * A dataset that is on draws all its distributions. One that is off draws only those the options
   * or the person named, which is the dataset's map with the others hidden: the map needs the
   * dataset's own id on for its tiles to be drawn at all.
   */
  const visible = computed(() => {
    const on = new Set(active.value)
    return built.value.layers.flatMap((layer) => {
      const children = layer.children ?? []
      if (on.has(layer.id)) return [layer.id, ...children.map((c) => c.id)]
      const named = children.filter((child) => on.has(child.id))
      return named.length ? [layer.id, ...named.map((c) => c.id)] : []
    })
  })

  const liveFeeds = computed<LiveFeedSpec[]>(() =>
    built.value.live.filter((feed) => active.value.includes(feed.layerId)),
  )

  function set(ids: string[]) {
    active.value = ids
  }

  function toggle(id: string) {
    refused.value = false
    if (active.value.includes(id)) {
      set(active.value.filter((entry) => entry !== id))
      return true
    }
    if (active.value.length >= maxLayers) {
      refused.value = true
      return false
    }
    set([...active.value, id])
    return true
  }

  const distributionFor = (id: string) => distributions.value.get(id)

  async function distribution(id: string): Promise<Distribution | undefined> {
    if (!isDistributionId(id)) return undefined
    const known = distributions.value.get(id)
    if (known) return known
    try {
      const loaded = await loadDistribution(client.value, id, lifetime.signal)
      put(distributions, id, loaded)
      return loaded
    } catch {
      return undefined
    }
  }

  return {
    railState,
    rows,
    active,
    visible,
    layers: computed(() => built.value.layers),
    liveFeeds,
    tools,
    failed,
    refused,
    toggle,
    reloadRail: () => loadRail(),
    datasetOf,
    distributionFor,
    distribution,
    total: computed(() => rows.value.length),
  }
}
