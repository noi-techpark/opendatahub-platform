<script setup lang="ts">
import { Alert, Button, Modal } from '@odh/design-system'
import {
  compactShape,
  shapeBounds,
  ShapeTooComplexError,
  type Area,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import type { AreaFilterValue } from './area-map.ts'

const props = defineProps<{ shape: Area | undefined }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ apply: [shape: Area | undefined] }>()

const MapAreaFilter = defineAsyncComponent(
  async () => (await import('./area-map.ts')).MapAreaFilter,
)

const { t } = useMessages()
const draft = ref<AreaFilterValue>()
const tooComplex = ref(false)

// Only a single polygon can be edited on the map; any other shape starts from a clean map.
function startingValue(): AreaFilterValue | undefined {
  const shape = props.shape
  const bbox = shape && shapeBounds(shape)
  if (shape?.type !== 'Polygon' || !bbox) return undefined
  return { geometry: shape as AreaFilterValue['geometry'], bbox }
}

watch(open, (isOpen) => {
  if (!isOpen) return
  draft.value = startingValue()
  tooComplex.value = false
})

function apply() {
  tooComplex.value = false
  const geometry = draft.value?.geometry
  if (!geometry) {
    emit('apply', undefined)
    open.value = false
    return
  }
  try {
    emit('apply', compactShape(geometry as Area))
    open.value = false
  } catch (error) {
    if (!(error instanceof ShapeTooComplexError)) throw error
    tooComplex.value = true
  }
}

const labels = computed(() => ({
  map: t('discovery.search.area.map'),
  drawRectangle: t('discovery.search.area.drawRectangle'),
  drawPolygon: t('discovery.search.area.drawPolygon'),
  cancel: t('discovery.search.area.cancel'),
  clear: t('discovery.search.area.clear'),
  coordinates: t('discovery.search.area.coordinates'),
  west: t('discovery.search.area.west'),
  south: t('discovery.search.area.south'),
  east: t('discovery.search.area.east'),
  north: t('discovery.search.area.north'),
  apply: t('discovery.search.area.set'),
  invalidBounds: t('discovery.search.area.invalidBounds'),
  hintRectangle: t('discovery.search.area.hintRectangle'),
  hintPolygon: t('discovery.search.area.hintPolygon'),
}))

const controlLabels = computed(() => ({
  'NavigationControl.ZoomIn': t('discovery.search.area.zoomIn'),
  'NavigationControl.ZoomOut': t('discovery.search.area.zoomOut'),
  'AttributionControl.ToggleAttribution': t(
    'discovery.search.area.attribution',
  ),
}))
</script>

<template>
  <Modal
    v-model:open="open"
    size="lg"
    :title="t('discovery.search.area.title')"
    :description="t('discovery.search.area.description')"
    :close-label="t('common.close')"
  >
    <MapAreaFilter
      v-if="open"
      v-model="draft"
      :labels="labels"
      :control-labels="controlLabels"
    />
    <Alert v-if="tooComplex" tone="danger" class="mt-3">
      {{ t('discovery.search.area.tooComplex') }}
    </Alert>
    <template #footer>
      <Button @click="draft = undefined">
        {{ t('discovery.search.area.clear') }}
      </Button>
      <Button variant="primary" @click="apply">
        {{ t('discovery.search.area.apply') }}
      </Button>
    </template>
  </Modal>
</template>
