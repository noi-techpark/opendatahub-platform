<script setup lang="ts">
import type { BBox } from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { computed, defineAsyncComponent } from 'vue'

const props = defineProps<{ bbox: BBox }>()

const MapView = defineAsyncComponent(
  async () => (await import('../map/map-view.ts')).MapView,
)

const { t } = useMessages()

const features = computed(() => {
  const [west, south, east, north] = props.bbox
  return [
    {
      id: 'extent',
      label: t('discovery.extent.label'),
      geometry: {
        type: 'Polygon' as const,
        coordinates: [
          [
            [west, south],
            [east, south],
            [east, north],
            [west, north],
            [west, south],
          ] as [number, number][],
        ],
      },
    },
  ]
})

// The map's own fit keeps room for a toolbar this small map does not have.
function collapseAttribution(map: MapLibreMap) {
  const attribution = map
    .getContainer()
    .querySelector('.maplibregl-ctrl-attrib')
  attribution?.classList.remove('maplibregl-compact-show')
  attribution?.removeAttribute('open')
}

function fit(map: MapLibreMap) {
  map.resize()
  // The attribution stays one click away, so it does not cover this small map.
  collapseAttribution(map)
  map.once('idle', () => collapseAttribution(map))
  const [west, south, east, north] = props.bbox
  map.fitBounds(
    [
      [west, south],
      [east, north],
    ],
    { padding: 16, maxZoom: 15, duration: 0 },
  )
}
</script>

<template>
  <div class="bg-surface-muted rounded-control aspect-[16/10] overflow-hidden">
    <MapView
      class="!min-h-0"
      :features="features"
      :selectable="false"
      :show-list="false"
      :fit-to-data="false"
      :labels="{ map: t('discovery.extent.label') }"
      @ready="fit"
    />
  </div>
</template>
