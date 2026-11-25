<script setup lang="ts">
import type { BBox } from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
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
      label: t('discovery.dataset.extent.label'),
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

const text = computed(
  () =>
    `${props.bbox[0].toFixed(2)}, ${props.bbox[1].toFixed(2)} – ${props.bbox[2].toFixed(2)}, ${props.bbox[3].toFixed(2)}`,
)
</script>

<template>
  <div class="bg-surface-muted rounded-control aspect-[16/10] overflow-hidden">
    <MapView
      :features="features"
      :selectable="false"
      :show-list="false"
      :labels="{ map: t('discovery.dataset.extent.label') }"
    />
  </div>
  <p class="text-body-sm mt-3 font-mono">{{ text }}</p>
  <p class="text-body text-ink-muted mt-2">
    {{ t('discovery.dataset.extent.caption') }}
  </p>
</template>
