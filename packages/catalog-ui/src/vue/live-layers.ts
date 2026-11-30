import type { MapFeatureInput, MapLayerSpec } from 'opendatahub-vue-design/map'
import {
  computed,
  onScopeDispose,
  ref,
  shallowRef,
  toValue,
  unref,
  watch,
  type MaybeRef,
  type MaybeRefOrGetter,
} from 'vue'
import { createLivePoller } from '../core/map/live-poller.ts'
import { liveFeatureStyle } from '../core/map/live-style.ts'
import type { LiveFeedSpec } from '../core/map/layers.ts'
import type { LiveStatus } from '../core/map/live-poller.ts'

/** What a page says of one feed it reads: waiting for the first answer, how many it holds and when, or why it failed. */
export interface LiveLine {
  layerId: string
  title: string
  state: 'waiting' | 'ok' | 'error'
  count: number
  updatedAt: number | undefined
  reason: 'status' | 'size' | 'format' | 'url' | 'timeout' | undefined
  address: string
}

export interface LiveLayersInputs {
  /** Every layer of the map; those with a live source get the positions read for them. */
  layers: MaybeRefOrGetter<MapLayerSpec[]>
  /** The feeds to read now, which is the live layers that are on: the others are not read. */
  feeds: MaybeRefOrGetter<LiveFeedSpec[]>
  /** The page's own fetch; the global one by default. */
  fetcher?: MaybeRef<typeof fetch>
  onError?: (message: string) => void
}

const clockInterval = 5000

/**
 * The live layers of a map the page owns (ADR 0019): a poller reads the feeds that are given, and
 * the positions it reads are put into the layers' sources, so the map redraws only those layers.
 * A feed that leaves the list stops being read and forgets its positions; the polling ends with
 * the scope.
 */
export function useLiveLayers({
  layers,
  feeds,
  fetcher,
  onError,
}: LiveLayersInputs) {
  const positions = shallowRef(new Map<string, MapFeatureInput[]>())
  const status = shallowRef(new Map<string, LiveStatus>())
  const now = ref(Date.now())

  const poller = createLivePoller({
    fetch: (input, init) => (unref(fetcher) ?? fetch)(input, init),
    onFeatures: (id, list) => {
      positions.value = new Map(positions.value).set(id, list)
    },
    onStatus: (id, next) => {
      status.value = new Map(status.value).set(id, next)
      now.value = Date.now()
      if (next.state === 'error') onError?.(`${id}: ${next.error.reason}`)
    },
  })

  function forget<T>(held: Map<string, T>, wanted: Set<string>) {
    const kept = new Map([...held].filter(([id]) => wanted.has(id)))
    return kept.size === held.size ? held : kept
  }

  watch(
    () => toValue(feeds),
    (next) => {
      poller.setFeeds(next)
      const wanted = new Set(next.map((feed) => feed.layerId))
      positions.value = forget(positions.value, wanted)
      status.value = forget(status.value, wanted)
    },
    { immediate: true },
  )

  const ticker = setInterval(() => (now.value = Date.now()), clockInterval)
  onScopeDispose(() => {
    poller.stop()
    clearInterval(ticker)
  })

  const mapLayers = computed<MapLayerSpec[]>(() =>
    toValue(layers).map((layer) =>
      layer.source?.type === 'live'
        ? {
            ...layer,
            source: {
              ...layer.source,
              features: positions.value.get(layer.id) ?? [],
            },
          }
        : layer,
    ),
  )

  const lines = computed<LiveLine[]>(() =>
    toValue(feeds).map((feed) => {
      const current = status.value.get(feed.layerId)
      const layer = toValue(layers).find((item) => item.id === feed.layerId)
      return {
        layerId: feed.layerId,
        title: layer?.title ?? feed.layerId,
        state: current?.state ?? 'waiting',
        count: current?.state === 'ok' ? current.count : 0,
        updatedAt: current?.state === 'ok' ? current.updatedAt : undefined,
        reason: current?.state === 'error' ? current.error.reason : undefined,
        address: feed.url,
      }
    }),
  )

  return {
    mapLayers,
    positions,
    lines,
    now,
    refresh: (layerId: string) => poller.refresh(layerId),
    featureStyle: liveFeatureStyle(),
  }
}
