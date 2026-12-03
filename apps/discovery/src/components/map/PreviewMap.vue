<script setup lang="ts">
import type {
  MapErrorEvent,
  MapFeatureStyle,
  MapLayerFeature,
  MapLayerSpec,
  MapStateEvent,
  Position,
} from 'opendatahub-vue-design/map'
import type { BBox } from '@opendatahub/catalog-ui'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { computed, ref, shallowRef, watch } from 'vue'
import FeatureDetail from './FeatureDetail.vue'
import { MapView } from './map-view.ts'
import { tileZooms, type PreviewLayerMeta } from './preview-layers.ts'

const props = withDefaults(
  defineProps<{
    layers: MapLayerSpec[]
    bbox: BBox | undefined
    label: string
    /** Names the distribution of a record in its details; off when the map has only one. */
    showSource?: boolean
    /** The view the URL gave, which the map starts at instead of fitting the extent. */
    initial?: { center?: Position; zoom?: number }
    /** The key to the pins over the map; off where a list of the layers beside it is the key. */
    showLegend?: boolean
    /** What a live marker shows: its label, its bearing, whether it is stale. */
    featureStyle?: (feature: MapLayerFeature) => MapFeatureStyle | undefined
  }>(),
  { showLegend: true, initial: undefined, featureStyle: undefined },
)

const emit = defineEmits<{
  state: [event: MapStateEvent]
  error: [event: MapErrorEvent]
  ready: [map: MapLibreMap]
}>()

/** Ids of the layers that are on; undefined is all of them. */
const visible = defineModel<string[] | undefined>('visible')
/** The selected record, `<layer id>:<record id>`. */
const selected = defineModel<string | undefined>('selected')

const { t, template } = useMessages()
const { current: locale } = useLocale()
const view = ref<{
  flyTo(target: { center: Position; zoom?: number }): void
} | null>(null)
const map = shallowRef<MapLibreMap>()

// The map fills the `{count}`, `{layer}` ... placeholders in itself, so the messages keep them as written.
const labels = computed(() => ({
  map: props.label,
  list: template('discovery.map.view.list'),
  cluster: template('discovery.map.view.cluster'),
  close: template('discovery.map.view.close'),
  loading: template('discovery.map.view.loading'),
  loadError: template('discovery.map.view.loadError'),
  keyboard: template('discovery.map.view.keyboard'),
  search: template('discovery.map.view.search'),
  inView: template('discovery.map.view.inView'),
  matches: template('discovery.map.view.matches'),
  noneInView: template('discovery.map.view.noneInView'),
  noMatches: template('discovery.map.view.noMatches'),
  zoomIn: template('discovery.map.view.zoomIn'),
  back: template('discovery.map.view.back'),
  showMore: template('discovery.map.view.showMore'),
  clusterPartial: template('discovery.map.view.clusterPartial'),
  chosen: template('discovery.map.view.chosen'),
  inClusters: template('discovery.map.view.inClusters'),
  zoomToLayers: template('discovery.map.view.zoomToLayers'),
  moreLayers: template('discovery.map.view.moreLayers'),
  noneInArea: template('discovery.map.view.noneInArea'),
  noLongerReported: template('discovery.map.view.noLongerReported'),
  groupHere: template('discovery.map.view.groupHere'),
  perLayer: template('discovery.map.view.perLayer'),
  showPlaces: template('discovery.map.view.showPlaces'),
  zoomed: template('discovery.map.view.zoomed'),
  nothingOn: template('discovery.map.nothingOn'),
}))
const controlLabels = computed(() => ({
  'NavigationControl.ZoomIn': t('discovery.map.controls.zoomIn'),
  'NavigationControl.ZoomOut': t('discovery.map.controls.zoomOut'),
  'AttributionControl.ToggleAttribution': t(
    'discovery.map.controls.attribution',
  ),
}))

function fit(target: MapLibreMap, box: BBox | undefined) {
  if (!box) return
  const [west, south, east, north] = box
  const { lowest, deepest } = tileZooms(props.layers)
  target.fitBounds(
    [
      [west, south],
      [east, north],
    ],
    { padding: 40, maxZoom: Math.min(deepest, 15), duration: 0 },
  )
  // A wide extent on a narrow screen fits below the lowest zoom with tiles, where nothing is drawn.
  if (props.layers.length > 0 && target.getZoom() < lowest) {
    target.setZoom(lowest)
  }
}

function ready(target: MapLibreMap) {
  map.value = target
  if (!props.initial?.center) fit(target, props.bbox)
  emit('ready', target)
}

watch(
  () => props.bbox,
  (box) => {
    if (map.value && !props.initial?.center) fit(map.value, box)
  },
)

function sourceOf(layer: MapLayerSpec | undefined) {
  if (!props.showSource || !layer) return undefined
  const meta = layer.meta as PreviewLayerMeta
  return { title: meta.sourceTitle, href: meta.href }
}

defineExpose({
  flyTo: (target: { center: Position; zoom?: number }) =>
    view.value?.flyTo(target),
})
</script>

<template>
  <div
    class="rounded-control border-line bg-surface-muted relative h-[60vh] min-h-[360px] overflow-hidden border lg:h-[70vh]"
  >
    <MapView
      ref="view"
      v-model:visible="visible"
      v-model:selected="selected"
      :layers="layers"
      :show-legend="showLegend"
      :center="initial?.center"
      :zoom="initial?.zoom"
      :feature-style="featureStyle"
      :labels="labels"
      :locale="locale"
      :control-labels="controlLabels"
      @state="emit('state', $event)"
      @error="emit('error', $event)"
      @ready="ready"
    >
      <template v-if="$slots.status" #status>
        <slot name="status" />
      </template>
      <template #detail="{ record, layer }">
        <FeatureDetail
          :title="record.title"
          :properties="record.properties"
          :source="sourceOf(layer)"
        />
      </template>
    </MapView>
  </div>
</template>
