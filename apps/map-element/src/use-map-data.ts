import {
  datasetLayers,
  datasetPageUrl,
  entryBase,
  labelIn,
  liveCandidates,
  localized,
} from '@opendatahub/catalog-ui'
import type {
  Collection,
  CollectionSummary,
  Dataset,
  EntryTitles,
  Language,
  LiveFeedSpec,
  Tool,
} from '@opendatahub/catalog-ui'
import type { MapLayerMarker, MapLayerSpec } from 'opendatahub-vue-design/map'
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import type { Ref } from 'vue'
import {
  catalogClient,
  collectionIdOf,
  isDatasetId,
  loadCollection,
  loadDataset,
  loadRailCollections,
  loadTools,
} from './catalog.ts'
import { maxLayers } from './options.ts'
import type { MapOptions } from './options.ts'

/**
 * How a row takes part in the map: a `switch` turns it on and off, `with-collection` is drawn by its
 * collection's own map and follows it, `none` cannot be drawn at all.
 */
export type RailControl = 'switch' | 'with-collection' | 'none'

export interface RailRow {
  id: string
  title: string
  category: string
  color: string | undefined
  initial: string | undefined
  /** The marker the map draws in the layer's pins; its symbol is drawn in the swatch. */
  marker: MapLayerMarker | undefined
  /** A row for a live feed, under its collection or on its own. */
  live: boolean
  on: boolean
  control: RailControl
  /** The catalog's page of a dataset; absent for a collection and where the element has no catalog site. */
  href: string | undefined
  /** How many of the children are on the map now. */
  onMap: number
  /** The layers a row is drawn as when it has more than one, such as the routes and the stops of a transit feed; each has its own switch. */
  parts: RailRow[]
  children: RailRow[]
}

export type RailState = 'loading' | 'ready' | 'error'

interface Inputs {
  options: Ref<MapOptions>
  lang: Ref<Language>
  entryTitles: Ref<EntryTitles>
  fetcher: Ref<typeof fetch>
  onError: (message: string) => void
}

/**
 * What the map shows and where it comes from: the collections of the rail, the collections and
 * datasets the options name, the live children of the collections that are on, and the tools.
 * Everything is read from the catalog's public API; a read that fails leaves its row off the map
 * and tells the host, it never empties the others.
 */
export function useMapData({
  options,
  lang,
  entryTitles,
  fetcher,
  onError,
}: Inputs) {
  const client = computed(() =>
    catalogClient(options.value.apiBase, fetcher.value),
  )
  const railCollections = shallowRef<CollectionSummary[]>([])
  const railState = ref<RailState>('loading')
  const collections = shallowRef(new Map<string, Collection>())
  const datasets = shallowRef(new Map<string, Dataset>())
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

  /** `quiet` is for a read that only decorates, such as the collection of a live feed: its failure is no failed layer. */
  async function ensure(id: string, quiet = false) {
    if (pending.has(id)) return
    if (isDatasetId(id) ? datasets.value.has(id) : collections.value.has(id))
      return
    pending.add(id)
    try {
      if (isDatasetId(id)) {
        put(datasets, id, await loadDataset(client.value, id, lifetime.signal))
      } else {
        put(
          collections,
          id,
          await loadCollection(client.value, id, lifetime.signal),
        )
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
      railCollections.value = await loadRailCollections(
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
      for (const named of ids) {
        const id = entryBase(named)
        void ensure(id)
        if (isDatasetId(id)) void ensure(collectionIdOf(id), true)
      }
    },
    { immediate: true, deep: true },
  )

  const inRail = computed(
    () => new Set(railCollections.value.map((collection) => collection.id)),
  )

  /** The rail's collections first, as the person listed them, then what the options name that the rail does not. */
  const collectionInputs = computed<Array<Collection | CollectionSummary>>(
    () => [
      ...railCollections.value.map(
        (summary) => collections.value.get(summary.id) ?? summary,
      ),
      ...[...collections.value.values()].filter(
        (collection) => !inRail.value.has(collection.id) && collection.preview,
      ),
    ],
  )

  const built = computed(() =>
    datasetLayers(
      {
        collections: collectionInputs.value,
        datasets: [...datasets.value.values()],
      },
      { lang: lang.value, entryTitles: entryTitles.value },
    ),
  )

  /** A layer is on when it is named, or the layer it is a part of is: naming a collection turns on its routes and stops. */
  const isOn = (layerId: string) =>
    active.value.includes(layerId) || active.value.includes(entryBase(layerId))

  const collectionOf = (
    id: string,
  ): Collection | CollectionSummary | undefined =>
    collections.value.get(id) ??
    railCollections.value.find((item) => item.id === id)

  function categoryOf(layer: MapLayerSpec): string {
    const id = (layer.meta as { collectionId?: string } | undefined)
      ?.collectionId
    return (id ? collectionOf(id)?.categories[0] : undefined) ?? ''
  }

  function titleOf(id: string, fallback: string) {
    const collection = collectionOf(id)
    if (collection) return localized(collection.detail, lang.value).title
    const dataset = datasets.value.get(id)
    return dataset ? localized(dataset.detail, lang.value).title : fallback
  }

  const rows = computed<RailRow[]>(() => {
    const layers = built.value.layers
    const bases = [...new Set(layers.map((layer) => entryBase(layer.id)))]
    const parents = new Set(bases.filter((id) => !isDatasetId(id)))
    const isLive = (id: string) =>
      built.value.live.some((feed) => feed.layerId === id)
    const childOf = (id: string) =>
      isLive(id) && parents.has(collectionIdOf(id))
    const known = new Map(layers.map((entry) => [entry.id, entry]))
    const site = options.value.catalogSite
    const row = (
      layer: MapLayerSpec,
      control: RailControl,
      children: RailRow[] = [],
    ): RailRow => ({
      id: layer.id,
      title: layer.title,
      category: categoryOf(layer),
      color: layer.color,
      initial: layer.initial,
      marker: layer.marker,
      live: isLive(layer.id),
      on: isOn(layer.id),
      control,
      href: undefined,
      onMap: children.filter((child) => child.on).length,
      parts: [],
      children,
    })

    /**
     * Every dataset of a collection: the live feeds, which switch, then those the collection's map
     * draws, which switch only while the collection is off and are drawn with it otherwise, then the
     * ones that cannot be drawn, which only link to their page.
     */
    function datasetRows(
      collectionId: string,
      keys: MapLayerSpec[],
    ): RailRow[] {
      const collectionOn = active.value.includes(collectionId)
      const summaries = collections.value.get(collectionId)?.datasets ?? []
      const summaryTitles = new Map(
        summaries.map((item) => [item.id, labelIn(item.title, lang.value)]),
      )
      const drawn = new Map(keys.map((c) => [c.id, c]))
      const feeds = new Set([
        ...liveCandidates(summaries).map((item) => item.id),
        ...layers
          .filter(
            (entry) =>
              childOf(entry.id) && collectionIdOf(entry.id) === collectionId,
          )
          .map((entry) => entry.id),
      ])
      const ids = new Set([
        ...feeds,
        ...drawn.keys(),
        ...summaries.map((item) => item.id),
      ])
      return [...ids].map((id) => {
        const control: RailControl = feeds.has(id)
          ? 'switch'
          : drawn.has(id)
            ? collectionOn
              ? 'with-collection'
              : 'switch'
            : 'none'
        const spec = known.get(id) ?? drawn.get(id)
        return {
          ...row(spec ?? { id, title: id, kind: id }, control),
          live: feeds.has(id),
          title: summaryTitles.get(id) ?? spec?.title ?? id,
          on: active.value.includes(id) || control === 'with-collection',
          href: site ? datasetPageUrl(site, id) : undefined,
        }
      })
    }

    /** One row for a layer and everything drawn for it: a layer of its own, or the routes and stops it was split into. */
    function baseRow(base: string): RailRow {
      const group = layers.filter((layer) => entryBase(layer.id) === base)
      const own = group.find((layer) => layer.id === base)
      const lead = own ?? group[0]!
      const layer = own ?? { ...lead, id: base, title: titleOf(base, base) }
      const keys = group.flatMap((member) => member.children ?? [])
      const children = parents.has(base) ? datasetRows(base, keys) : []
      return {
        ...row(layer, 'switch', children),
        on: group.some((member) => isOn(member.id)),
        parts: group
          .filter((member) => member.id !== base)
          .map((member) => row(member, 'switch')),
      }
    }

    return bases.filter((base) => !childOf(base)).map(baseRow)
  })

  /**
   * A collection that is on draws all its datasets. One that is off draws only those the options
   * or the person named, which is the collection's map with the others hidden: the map needs the
   * collection's own id on for its tiles to be drawn at all.
   */
  const visible = computed(() => {
    const on = new Set(active.value)
    const ids = built.value.layers.flatMap((layer) => {
      const children = layer.children ?? []
      if (isOn(layer.id)) return [layer.id, ...children.map((c) => c.id)]
      const named = children.filter((child) => on.has(child.id))
      return named.length ? [layer.id, ...named.map((c) => c.id)] : []
    })
    return [...new Set(ids)]
  })

  const liveFeeds = computed<LiveFeedSpec[]>(() =>
    built.value.live.filter((feed) => active.value.includes(feed.layerId)),
  )

  function set(ids: string[]) {
    active.value = ids
  }

  function turnOn(id: string) {
    if (active.value.length >= maxLayers) {
      refused.value = true
      return false
    }
    set([...active.value, id])
    return true
  }

  /** A layer drawn as several is one switch: on when any part is, and then it turns all of them off. */
  function toggleWhole(id: string, parts: string[]) {
    const mine = new Set([id, ...parts])
    if (parts.some(isOn)) {
      set(active.value.filter((entry) => !mine.has(entry)))
      return true
    }
    return turnOn(id)
  }

  /** One part of a layer drawn as several: while the whole is named, switching a part off names the others instead. */
  function togglePart(id: string, siblings: string[]) {
    const whole = entryBase(id)
    if (active.value.includes(whole)) {
      const others = siblings.filter((part) => part !== id && part !== whole)
      set([...active.value.filter((entry) => entry !== whole), ...others])
      return true
    }
    if (active.value.includes(id)) {
      set(active.value.filter((entry) => entry !== id))
      return true
    }
    return turnOn(id)
  }

  function toggle(id: string) {
    refused.value = false
    const parts = built.value.members[id]
    if (parts) return toggleWhole(id, parts)
    const siblings = built.value.members[entryBase(id)]
    if (siblings && entryBase(id) !== id) return togglePart(id, siblings)
    if (active.value.includes(id)) {
      set(active.value.filter((entry) => entry !== id))
      return true
    }
    return turnOn(id)
  }

  const datasetFor = (id: string) => datasets.value.get(id)

  async function dataset(id: string): Promise<Dataset | undefined> {
    if (!isDatasetId(id)) return undefined
    const known = datasets.value.get(id)
    if (known) return known
    try {
      const loaded = await loadDataset(client.value, id, lifetime.signal)
      put(datasets, id, loaded)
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
    collectionOf,
    datasetFor,
    dataset,
    total: computed(() => rows.value.length),
  }
}
