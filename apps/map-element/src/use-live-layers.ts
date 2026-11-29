import type { MapFeatureInput, MapLayerSpec } from 'opendatahub-vue-design/map'
import { createLivePoller, liveFeatureStyle } from '@opendatahub/catalog-ui'
import type { LiveFeedSpec, LiveStatus } from '@opendatahub/catalog-ui'
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from 'vue'
import type { Ref } from 'vue'
import type { LiveLine } from './LiveStatus.vue'

interface Inputs {
  layers: Ref<MapLayerSpec[]>
  feeds: Ref<LiveFeedSpec[]>
  fetcher: Ref<typeof fetch>
  onError: (message: string) => void
}

/**
 * The live layers: a poller the element owns reads the feeds of the layers that are on, and the
 * positions it reads are put into the layers' sources, so the map redraws only those layers.
 */
export function useLiveLayers({ layers, feeds, fetcher, onError }: Inputs) {
  const positions = shallowRef(new Map<string, MapFeatureInput[]>())
  const status = shallowRef(new Map<string, LiveStatus>())
  const now = ref(Date.now())
  let ticker: ReturnType<typeof setInterval> | undefined

  const poller = createLivePoller({
    fetch: (input, init) => fetcher.value(input, init),
    onFeatures: (id, list) => {
      positions.value = new Map(positions.value).set(id, list)
    },
    onStatus: (id, next) => {
      status.value = new Map(status.value).set(id, next)
      now.value = Date.now()
      if (next.state === 'error') onError(`${id}: ${next.error.reason}`)
    },
  })
  watch(feeds, (next) => poller.setFeeds(next), { immediate: true })

  onMounted(() => {
    ticker = setInterval(() => (now.value = Date.now()), 5000)
  })
  onBeforeUnmount(() => {
    poller.stop()
    if (ticker) clearInterval(ticker)
  })

  const mapLayers = computed<MapLayerSpec[]>(() =>
    layers.value.map((layer) =>
      layer.source?.type === 'live'
        ? {
            ...layer,
            source: {
              type: 'live',
              features: positions.value.get(layer.id) ?? [],
            },
          }
        : layer,
    ),
  )

  const lines = computed<LiveLine[]>(() =>
    feeds.value.map((feed) => {
      const current = status.value.get(feed.layerId)
      const layer = layers.value.find((item) => item.id === feed.layerId)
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
