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
import { useMessages } from '@opendatahub/i18n/vue'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { computed, ref, shallowRef, watch } from 'vue'
import FeatureDetail from './FeatureDetail.vue'
import { MapView } from './map-view.ts'
import { tileZooms, type PreviewLayerMeta } from './preview-layers.ts'

const props = defineProps<{
  layers: MapLayerSpec[]
  bbox: BBox | undefined
  label: string
  /** Names the distribution of a record in its details; off when the map has only one. */
  showSource?: boolean
  /** The view the URL gave, which the map starts at instead of fitting the extent. */
  initial?: { center?: Position; zoom?: number }
  /** What a live marker shows: its label, its bearing, whether it is stale. */
  featureStyle?: (feature: MapLayerFeature) => MapFeatureStyle | undefined
}>()

const emit = defineEmits<{
  state: [event: MapStateEvent]
  error: [event: MapErrorEvent]
  ready: [map: MapLibreMap]
}>()

/** Ids of the layers that are on; undefined is all of them. */
const visible = defineModel<string[] | undefined>('visible')
/** The selected record, `<layer id>:<record id>`. */
const selected = defineModel<string | undefined>('selected')

const { t } = useMessages()
const view = ref<{
  flyTo(target: { center: Position; zoom?: number }): void
} | null>(null)
const map = shallowRef<MapLibreMap>()

const labels = computed(() => ({
  map: props.label,
  list: t('discovery.map.view.list'),
  cluster: t('discovery.map.view.cluster'),
  close: t('discovery.map.view.close'),
  loading: t('discovery.map.view.loading'),
  loadError: t('discovery.map.view.loadError'),
  keyboard: t('discovery.map.view.keyboard'),
  search: t('discovery.map.view.search'),
  inView: t('discovery.map.view.inView'),
  matches: t('discovery.map.view.matches'),
  noneInView: t('discovery.map.view.noneInView'),
  noMatches: t('discovery.map.view.noMatches'),
  zoomIn: t('discovery.map.view.zoomIn'),
  back: t('discovery.map.view.back'),
  showMore: t('discovery.map.view.showMore'),
  clusterPartial: t('discovery.map.view.clusterPartial'),
  chosen: t('discovery.map.view.chosen'),
  inClusters: t('discovery.map.view.inClusters'),
  zoomTo: t('discovery.map.view.zoomTo'),
  perLayer: t('discovery.map.view.perLayer'),
  showPlaces: t('discovery.map.view.showPlaces'),
  zoomed: t('discovery.map.view.zoomed'),
  nothingOn: t('discovery.map.nothingOn'),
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
      :center="initial?.center"
      :zoom="initial?.zoom"
      :feature-style="featureStyle"
      :labels="labels"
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
