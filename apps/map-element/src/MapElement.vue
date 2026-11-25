<script setup lang="ts">
import { focusRing } from '@odh/design-system'
import { MapView, allLayers, simplifyShape } from '@odh/design-system/map'
import type {
  MapClusterEvent,
  MapErrorEvent,
  MapInView,
  MapLayerFeature,
  MapLayerSpec,
  MapSelectEvent,
  MapStateEvent,
} from '@odh/design-system/map'
import {
  areaActions,
  createLivePoller,
  liveFeatureStyle,
  localized,
  recordActions,
} from '@opendatahub/catalog-ui'
import type {
  ActionContext,
  DetailAction,
  Distribution,
  LayerMeta,
  LiveStatus,
} from '@opendatahub/catalog-ui'
import type { MapFeatureInput } from '@odh/design-system/map'
import { mapElementMessages } from '@opendatahub/i18n'
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  useHost,
  watch,
} from 'vue'
import ClusterDetail from './ClusterDetail.vue'
import type { AreaGroup } from './ClusterDetail.vue'
import LayerRail from './LayerRail.vue'
import LiveStatusLines from './LiveStatus.vue'
import type { LiveLine } from './LiveStatus.vue'
import { optionNames, resolveOptions } from './options.ts'
import PlaceSearch from './PlaceSearch.vue'
import RecordDetail from './RecordDetail.vue'
import { fill, resolveLanguage } from './text.ts'
import { useMapData } from './use-map-data.ts'

const props = defineProps<{
  config?: unknown
  lang?: string
  fetcher?: typeof fetch
  title?: unknown
  lng?: unknown
  lat?: unknown
  zoom?: unknown
  layers?: unknown
  rail?: unknown
  category?: unknown
  detail?: unknown
  tools?: unknown
  cluster?: unknown
  marker?: unknown
  attribution?: unknown
  area?: unknown
  catalogSite?: unknown
  apiBase?: unknown
  styleUrl?: unknown
}>()

defineOptions({ inheritAttrs: false })

const host = useHost()
const frame = ref<HTMLElement>()
const map = ref<InstanceType<typeof MapView>>()

const declared = ref<string | null>(null)
function readLanguage() {
  declared.value = host?.closest('[lang]')?.getAttribute('lang') ?? null
}
const watcher = new MutationObserver(readLanguage)
const language = computed(() =>
  resolveLanguage(props.lang ?? declared.value, navigator.languages),
)
const text = computed(() => mapElementMessages[language.value])

const options = computed(
  () =>
    resolveOptions(
      Object.fromEntries(
        optionNames.map((name) => [
          name,
          (props as Record<string, unknown>)[name],
        ]),
      ),
      props.config,
    ).options,
)
const fetcher = computed<typeof fetch>(
  () => props.fetcher ?? ((input, init) => fetch(input, init)),
)

function emit(name: string, detail?: unknown, cancelable = false) {
  return (
    host?.dispatchEvent(
      new CustomEvent(name, {
        detail,
        bubbles: true,
        composed: true,
        cancelable,
      }),
    ) ?? true
  )
}
const widgetEvent = (name: string, detail?: unknown) =>
  emit(`odh-widget-${name}`, detail)

const data = useMapData({
  options,
  lang: language,
  fetcher,
  onError: (message) => widgetEvent('error', { message }),
})

watch(
  () => options.value.detail,
  (detail) => host?.setAttribute('data-detail', detail),
  { immediate: true },
)

const liveFeatures = shallowRef(new Map<string, MapFeatureInput[]>())
const liveStatus = shallowRef(new Map<string, LiveStatus>())
const now = ref(Date.now())
let ticker: ReturnType<typeof setInterval> | undefined

const poller = createLivePoller({
  fetch: (input, init) => fetcher.value(input, init),
  onFeatures: (id, list) => {
    liveFeatures.value = new Map(liveFeatures.value).set(id, list)
  },
  onStatus: (id, status) => {
    liveStatus.value = new Map(liveStatus.value).set(id, status)
    now.value = Date.now()
    if (status.state === 'error') {
      widgetEvent('error', { message: `${id}: ${status.error.reason}` })
    }
  },
})
watch(data.liveFeeds, (feeds) => poller.setFeeds(feeds), { immediate: true })

const mapLayers = computed<MapLayerSpec[]>(() =>
  data.layers.value.map((layer) =>
    layer.source?.type === 'live'
      ? {
          ...layer,
          source: {
            type: 'live',
            features: liveFeatures.value.get(layer.id) ?? [],
          },
        }
      : layer,
  ),
)

const featureStyle = liveFeatureStyle()

const liveLines = computed<LiveLine[]>(() =>
  data.liveFeeds.value.map((feed) => {
    const status = liveStatus.value.get(feed.layerId)
    const layer = data.layers.value.find((item) => item.id === feed.layerId)
    return {
      layerId: feed.layerId,
      title: layer?.title ?? feed.layerId,
      state: status?.state ?? 'waiting',
      count: status?.state === 'ok' ? status.count : 0,
      updatedAt: status?.state === 'ok' ? status.updatedAt : undefined,
      reason: status?.state === 'error' ? status.error.reason : undefined,
      address: feed.url,
    }
  }),
)

const railWidth = ref(0)
const compact = computed(() => railWidth.value > 0 && railWidth.value < 520)
const railOpen = ref(options.value.rail === 'open')
const railQuery = ref('')
const resize = new ResizeObserver(([entry]) => {
  const wasCompact = compact.value
  railWidth.value = entry?.contentRect.width ?? 0
  if (compact.value !== wasCompact) {
    railOpen.value = compact.value ? false : options.value.rail === 'open'
  }
})
watch(
  () => options.value.rail,
  (rail) => (railOpen.value = !compact.value && rail === 'open'),
)

const note = computed(() => {
  if (data.refused.value) return fill(text.value.rail.tooMany, { max: 10 })
  if (data.failed.value.length)
    return fill(text.value.notes.layerFailed, {
      layer: data.failed.value.join(', '),
    })
  return ''
})
const failure = ref('')

const labels = computed(() => ({
  ...text.value.view,
  map: options.value.title || text.value.view.map,
}))
const controlLabels = computed(() => ({
  'NavigationControl.ZoomIn': text.value.controls.zoomIn,
  'NavigationControl.ZoomOut': text.value.controls.zoomOut,
  'AttributionControl.ToggleAttribution': text.value.controls.attribution,
}))

const clustering = computed(() =>
  options.value.cluster ? { strategy: options.value.cluster } : undefined,
)
const view = computed(() => ({
  center: [options.value.lng, options.value.lat] as [number, number],
  zoom: options.value.zoom,
}))
let current: MapStateEvent | undefined
watch(view, (next) => {
  const centre = current?.center
  const same =
    centre &&
    Math.abs(centre[0] - next.center[0]) < 1e-4 &&
    Math.abs(centre[1] - next.center[1]) < 1e-4 &&
    Math.abs((current?.zoom ?? 0) - next.zoom) < 0.05
  if (!same) map.value?.flyTo({ center: next.center, zoom: next.zoom })
})

const layerTitles = computed(() =>
  Object.fromEntries(
    allLayers(mapLayers.value).map((layer) => [layer.id, layer.title]),
  ),
)
const selectedKey = ref<string>()
const placeQuery = ref('')
const inView = ref<MapInView[]>([])

const actionContext = computed<ActionContext>(() => ({
  tools: data.tools.value,
  allow: options.value.tools.length ? options.value.tools : undefined,
  lang: language.value,
  catalogSite: options.value.catalogSite || undefined,
  labels: {
    api: text.value.detail.api,
    catalog: text.value.detail.catalog,
    dataset: text.value.detail.dataset,
    area: (count, tool) => fill(text.value.detail.area, { count, tool }),
  },
}))

const distributionIdOf = (layer: MapLayerSpec | undefined, fallback: string) =>
  (layer?.meta as LayerMeta | undefined)?.distributionId ?? fallback

function onSelect(event: MapSelectEvent) {
  const { feature, layer } = event
  emit('odh-map-select', {
    layerId: feature.layerId,
    id: feature.id,
    properties: feature.properties,
    meta: layer?.meta,
  })
  void data.distribution(distributionIdOf(layer, feature.layerId))
}

function actionsFor(record: MapLayerFeature, layer: MapLayerSpec | undefined) {
  const distribution = data.distributionFor(
    distributionIdOf(layer, record.layerId),
  )
  if (!distribution) return []
  const href = record.properties.href
  return recordActions(
    distribution,
    record.id,
    actionContext.value,
    typeof href === 'string' ? href : undefined,
  )
}

function datasetTitle(layer: MapLayerSpec | undefined) {
  const id = (layer?.meta as LayerMeta | undefined)?.datasetId
  const dataset = id ? data.datasetOf(id) : undefined
  return dataset ? localized(dataset.detail, language.value).title : undefined
}

const areaGroups = shallowRef<AreaGroup[]>([])
let areaRun = 0
async function onCluster(event: MapClusterEvent) {
  const run = ++areaRun
  const counts =
    event.layerCounts ?? (event.layer ? { [event.layer.id]: event.count } : {})
  const entries = Object.entries(counts).filter(([, count]) => count > 0)
  const distributions = await Promise.all(
    entries.map(([id]) => data.distribution(id)),
  )
  if (run !== areaRun) return
  const shape = simplifyShape(event.shape).wkt
  const known = allLayers(mapLayers.value)
  areaGroups.value = entries.flatMap(([id, count], index) => {
    const distribution: Distribution | undefined = distributions[index]
    if (!distribution) return []
    return [
      {
        layerId: id,
        title: known.find((layer) => layer.id === id)?.title ?? id,
        count,
        actions: areaActions(
          distribution,
          count,
          { bbox: event.bbox, shape },
          actionContext.value,
        ),
      },
    ]
  })
}

function navigate(action: DetailAction, click: MouseEvent) {
  const proceed = emit(
    'odh-widget-navigate',
    { kind: action.kind, toolId: action.toolId, url: action.href },
    true,
  )
  if (!proceed) click.preventDefault()
}

function chooseMember(layerId: string | undefined, id: string) {
  if (layerId) map.value?.select(layerId, id)
}

function choosePlace(place: MapInView) {
  if (place.layerId && place.id) map.value?.select(place.layerId, place.id)
  map.value?.flyTo({ center: place.position, zoom: 15 })
}

function refreshInView() {
  inView.value = map.value?.featuresInView() ?? []
}
watch([placeQuery, liveFeatures], refreshInView, { flush: 'post' })

function onState(event: MapStateEvent) {
  const moved =
    !current ||
    event.center[0] !== current.center[0] ||
    event.center[1] !== current.center[1] ||
    event.zoom !== current.zoom
  current = event
  emit('odh-map-state', event)
  if (moved) {
    widgetEvent('change', {
      lng: +event.center[0].toFixed(4),
      lat: +event.center[1].toFixed(4),
      zoom: +event.zoom.toFixed(1),
    })
  }
  refreshInView()
}

function onError(event: MapErrorEvent) {
  widgetEvent('error', { message: event.message, layerId: event.layerId })
  if (event.code === 'layer-failed') {
    failure.value = fill(text.value.notes.layerFailed, {
      layer: event.layerId ?? '',
    })
  }
}

function toggle(id: string) {
  if (data.toggle(id)) widgetEvent('change', { layers: data.active.value })
}

onMounted(() => {
  readLanguage()
  watcher.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['lang'],
    subtree: true,
  })
  if (frame.value) resize.observe(frame.value)
  ticker = setInterval(() => (now.value = Date.now()), 5000)
})
onBeforeUnmount(() => {
  watcher.disconnect()
  resize.disconnect()
  poller.stop()
  if (ticker) clearInterval(ticker)
})

defineExpose({ map })
</script>

<template>
  <section
    ref="frame"
    class="bg-surface text-ink relative flex h-full min-h-0 overflow-hidden"
  >
    <aside
      v-if="options.rail !== 'hidden'"
      v-show="railOpen"
      :aria-label="text.rail.title"
      :class="[
        'border-line bg-surface z-20 flex min-h-0 flex-none flex-col border-r',
        compact
          ? 'absolute inset-y-0 left-0 w-[min(280px,86%)] shadow-lg'
          : 'w-[248px]',
      ]"
    >
      <LayerRail
        v-model:query="railQuery"
        :rows="data.rows.value"
        :state="data.railState.value"
        :text="text"
        :active="data.active.value.length"
        :note="note"
        @toggle="toggle"
        @retry="data.reloadRail()"
        @hide="railOpen = false"
      />
    </aside>
    <div class="relative min-w-0 flex-1">
      <button
        v-if="options.rail !== 'hidden' && !railOpen"
        type="button"
        :class="[
          'rounded-control border-line-strong bg-surface text-body-sm absolute left-3 top-14 z-10 min-h-9 border px-2.5 font-bold',
          focusRing,
        ]"
        @click="railOpen = true"
      >
        {{ fill(text.rail.opener, { count: data.active.value.length }) }}
      </button>
      <MapView
        ref="map"
        v-model:selected="selectedKey"
        :layers="mapLayers"
        :visible="data.visible.value"
        :center="view.center"
        :zoom="view.zoom"
        :style-url="options.styleUrl"
        :clustering="clustering"
        :marker="{ shape: options.marker }"
        :attribution="options.attribution"
        :shape="options.area || undefined"
        :feature-style="featureStyle"
        :labels="labels"
        :control-labels="controlLabels"
        @ready="widgetEvent('ready')"
        @select="onSelect"
        @selectcluster="onCluster"
        @state="onState"
        @error="onError"
      >
        <template #toolbar>
          <h2
            v-if="options.title"
            class="text-body-sm rounded-control bg-surface/90 max-w-[40vw] truncate px-2 py-1 font-bold"
          >
            {{ options.title }}
          </h2>
        </template>
        <template #header>
          <PlaceSearch
            v-model:query="placeQuery"
            :places="inView"
            :layer-titles="layerTitles"
            :text="text"
            @choose="choosePlace"
            @highlight="map?.highlight($event)"
          />
        </template>
        <template #status>
          <LiveStatusLines
            :lines="liveLines"
            :now="now"
            :text="text"
            @refresh="poller.refresh($event)"
          />
        </template>
        <template #empty>{{ text.notes.nothingOn }}</template>
        <template #detail="{ record, layer }">
          <RecordDetail
            :record="record"
            :layer="layer"
            :dataset-title="datasetTitle(layer)"
            :actions="actionsFor(record, layer)"
            :text="text"
            @navigate="navigate"
          />
        </template>
        <template #cluster="slot">
          <ClusterDetail
            :event="slot"
            :groups="areaGroups"
            :text="text"
            @navigate="navigate"
            @choose="chooseMember"
          />
        </template>
      </MapView>
    </div>
  </section>
</template>
