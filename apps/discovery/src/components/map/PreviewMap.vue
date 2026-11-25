<script setup lang="ts">
import type { MapFeature, MapTileSource } from '@odh/design-system/map'
import type { BBox, Preview } from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { computed, ref, shallowRef, watch } from 'vue'
import FeatureDetail from './FeatureDetail.vue'
import { MapView } from './map-view.ts'

export interface MapSource {
  id: string
  title: string
  /** The colour token the source is drawn in, such as `map-kind-1`. */
  color: string
  /** A letter in the pins and the swatch, for layers whose colour repeats another's. */
  initial?: string
  preview: Preview
  /** Where the distribution of the source is, for the link in a feature's details. */
  href: string
}

const props = defineProps<{
  sources: MapSource[]
  bbox: BBox | undefined
  label: string
  /** Names the distribution of a feature in its details; off when the map has only one. */
  showSource?: boolean
}>()

const { t } = useMessages()
const map = shallowRef<MapLibreMap>()
const zoom = ref(0)
const selected = ref<string>()

const tiles = computed<MapTileSource[]>(() =>
  props.sources.map((source) => ({
    url: source.preview.tiles,
    layers: source.preview.layers,
    minzoom: source.preview.minzoom,
    maxzoom: source.preview.maxzoom,
    kind: source.id,
    initial: source.initial,
  })),
)
const kinds = computed(() =>
  Object.fromEntries(
    props.sources.map((source) => [source.id, { color: source.color }]),
  ),
)
const tooFar = computed(
  () =>
    props.sources.length > 0 &&
    zoom.value < Math.min(...props.sources.map((s) => s.preview.minzoom)),
)

const note = computed(() => {
  if (props.sources.length === 0) return t('discovery.map.nothingOn')
  return tooFar.value ? t('discovery.map.zoomNote') : ''
})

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
  const deepest = Math.max(...props.sources.map((s) => s.preview.maxzoom), 12)
  target.fitBounds(
    [
      [west, south],
      [east, north],
    ],
    { padding: 40, maxZoom: Math.min(deepest, 15), duration: 0 },
  )
  // A wide extent on a narrow screen fits below the lowest zoom with tiles, where nothing is drawn.
  const lowest = Math.min(...props.sources.map((s) => s.preview.minzoom))
  if (props.sources.length > 0 && target.getZoom() < lowest) {
    target.setZoom(lowest)
  }
}

function ready(target: MapLibreMap) {
  map.value = target
  zoom.value = target.getZoom()
  target.on('zoom', () => (zoom.value = target.getZoom()))
  fit(target, props.bbox)
}

watch(
  () => props.bbox,
  (box) => {
    if (map.value) fit(map.value, box)
  },
)

function sourceOf(feature: MapFeature) {
  if (!props.showSource) return undefined
  const source = props.sources.find((entry) => entry.id === feature.kind)
  return source && { title: source.title, href: source.href }
}
</script>

<template>
  <div
    class="rounded-control border-line bg-surface-muted relative h-[60vh] min-h-[360px] overflow-hidden border lg:h-[70vh]"
  >
    <MapView
      v-model:selected="selected"
      :tiles="tiles"
      :kinds="kinds"
      :labels="labels"
      :control-labels="controlLabels"
      @ready="ready"
    >
      <template #detail="{ feature }">
        <FeatureDetail
          :title="feature.label"
          :properties="feature.properties"
          :source="sourceOf(feature)"
        />
      </template>
    </MapView>
    <div
      role="status"
      class="pointer-events-none absolute left-1/2 top-3 z-10 -translate-x-1/2"
    >
      <p
        v-if="map && note"
        class="bg-surface text-body-sm rounded-control border-line border px-3 py-1.5"
      >
        {{ note }}
      </p>
    </div>
  </div>
</template>
