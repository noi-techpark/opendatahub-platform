<script setup lang="ts">
import { focusRing } from 'opendatahub-vue-design'
import { useLegacySelection } from '@opendatahub/catalog-ui/vue/legacy-links'
import { useLiveLayers } from '@opendatahub/catalog-ui/vue/live-layers'
import { allLayers, MapView } from 'opendatahub-vue-design/map'
import { computed, ref, useHost } from 'vue'
import ClusterDetail from './ClusterDetail.vue'
import LayerRail from './LayerRail.vue'
import LiveStatusLines from './LiveStatus.vue'
import PlaceSearch from './PlaceSearch.vue'
import RecordDetail from './RecordDetail.vue'
import { fill } from './text.ts'
import { useBaseMap } from './use-base-map.ts'
import { useDetails } from './use-details.ts'
import { useElementEnvironment } from './use-element-environment.ts'
import { useMapData } from './use-map-data.ts'
import { useMapState } from './use-map-state.ts'
import { useMapUrl } from './use-map-url.ts'
import type { MapHandle } from './use-map-state.ts'
import { useRail } from './use-rail.ts'
import { useRestoredState } from './use-restored-state.ts'
import { useStateReport } from './use-state-report.ts'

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
  selected?: unknown
  query?: unknown
  urlPrefix?: unknown
  apiBase?: unknown
  styleUrl?: unknown
}>()

defineOptions({ inheritAttrs: false })

const frame = ref<HTMLElement>()
const map = ref<MapHandle>()
const selectedKey = ref<string>()

const {
  language,
  text,
  options: hostOptions,
  fetcher,
  emit,
  widgetEvent,
} = useElementEnvironment(props)
const urlState = useMapUrl(hostOptions)
const options = urlState.options

const data = useMapData({
  options,
  lang: language,
  entryTitles: computed(() => text.value.entries),
  fetcher,
  onError: (message) => widgetEvent('error', { message }),
})
const live = useLiveLayers({
  layers: data.layers,
  feeds: data.liveFeeds,
  fetcher,
  onError: (message) => widgetEvent('error', { message }),
})
const baseMap = useBaseMap({ map, options, text, widgetEvent })
const state = useMapState({
  map,
  options,
  layers: live.mapLayers,
  changes: live.positions,
  text,
  widgetEvent,
})
const details = useDetails({
  data,
  options,
  language,
  text,
  layers: live.mapLayers,
  emit,
})
const sidebar = useRail({
  frame,
  options,
  text,
  data,
  problems: computed(() =>
    [
      baseMap.failed.value ? text.value.notes.noBaseMap : '',
      state.failure.value,
      urlState.overflow.value ? text.value.notes.urlOverflow : '',
    ].filter(Boolean),
  ),
})
const report = useStateReport({
  active: data.active,
  selected: selectedKey,
  query: sidebar.query,
  emit,
})
urlState.mirror({
  active: data.active,
  selected: selectedKey,
  query: sidebar.query,
  map,
})

useRestoredState({ options, selected: selectedKey, query: sidebar.query })

// A host with a router moves the map to a view of its own address with `element.flyTo({ center, zoom })`.
Object.assign(useHost() ?? {}, {
  flyTo: (target: { center: [number, number]; zoom?: number }) =>
    map.value?.flyTo(target),
})

function onState(event: Parameters<typeof state.onState>[0]) {
  state.onState(event)
  urlState.onState(event)
  report.onState(event)
}

const legacy = useLegacySelection({
  known: () => allLayers(live.mapLayers.value).map((layer) => layer.id),
  selected: () => selectedKey.value,
  select: (key) => {
    selectedKey.value = key
    urlState.replaceSelection(key)
  },
})

function onError(event: Parameters<typeof state.onError>[0]) {
  state.onError(event)
  urlState.onError(event)
  legacy.onError(event)
}

function onReady(instance: Parameters<typeof urlState.onReady>[0]) {
  const { lng, lat } = instance.getCenter()
  widgetEvent('ready', { center: [lng, lat], zoom: instance.getZoom() })
  urlState.onReady(instance)
}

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

function toggle(id: string) {
  if (data.toggle(id)) widgetEvent('change', { layers: data.active.value })
}

defineExpose({ map })
</script>

<template>
  <section
    ref="frame"
    class="bg-surface text-ink relative flex h-full min-h-0 overflow-hidden"
  >
    <aside
      v-if="options.rail !== 'hidden'"
      v-show="sidebar.open.value"
      :aria-label="text.rail.title"
      :class="[
        'border-line bg-surface z-20 flex min-h-0 flex-none flex-col border-r',
        sidebar.compact.value
          ? 'absolute inset-y-0 left-0 w-[min(280px,86%)] shadow-lg'
          : 'w-[248px]',
      ]"
    >
      <LayerRail
        v-model:query="sidebar.query.value"
        :rows="data.rows.value"
        :state="data.railState.value"
        :text="text"
        :active="data.active.value.length"
        :note="sidebar.note.value"
        @toggle="toggle"
        @retry="data.reloadRail()"
        @hide="sidebar.open.value = false"
      />
    </aside>
    <div class="relative min-w-0 flex-1">
      <button
        v-if="options.rail !== 'hidden' && !sidebar.open.value"
        type="button"
        :class="[
          'rounded-control border-line-strong bg-surface text-body-sm absolute left-3 top-14 z-10 min-h-9 border px-2.5 font-bold',
          focusRing,
        ]"
        @click="sidebar.open.value = true"
      >
        {{ fill(text.rail.opener, { count: data.active.value.length }) }}
      </button>
      <MapView
        ref="map"
        v-model:selected="selectedKey"
        :layers="live.mapLayers.value"
        :visible="data.visible.value"
        :center="state.view.value.center"
        :zoom="state.view.value.zoom"
        :style-url="baseMap.style.value"
        :clustering="clustering"
        :marker="{ shape: options.marker }"
        :attribution="options.attribution"
        :shape="options.area || undefined"
        :feature-style="live.featureStyle"
        :labels="labels"
        :control-labels="controlLabels"
        @ready="onReady"
        @select="details.onSelect"
        @selectcluster="details.onCluster"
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
            v-model:query="state.placeQuery.value"
            :places="state.inView.value"
            :layer-titles="state.layerTitles.value"
            :text="text"
            @choose="state.choosePlace"
            @highlight="map?.highlight($event)"
          />
        </template>
        <template #status>
          <LiveStatusLines
            :lines="live.lines.value"
            :now="live.now.value"
            :text="text"
            @refresh="live.refresh($event)"
          />
        </template>
        <template #empty>{{ text.notes.nothingOn }}</template>
        <template #detail="{ record, layer }">
          <RecordDetail
            :record="record"
            :layer="layer"
            :dataset-title="details.datasetTitle(layer)"
            :source-title="details.sourceTitle(layer)"
            :actions="details.actionsFor(record, layer)"
            :text="text"
            @navigate="details.navigate"
          />
        </template>
        <template #cluster="slot">
          <ClusterDetail
            :event="slot"
            :groups="details.areaGroups.value"
            :text="text"
            @navigate="details.navigate"
            @choose="state.chooseMember"
          />
        </template>
      </MapView>
    </div>
  </section>
</template>
