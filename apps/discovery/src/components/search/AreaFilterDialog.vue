<script setup lang="ts">
import { Alert, Button, Modal } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, defineAsyncComponent, ref, shallowRef, watch } from 'vue'
import type { AreaFilterValue } from './area-map.ts'
import { loadAreaMap } from './area-loader.ts'

const props = defineProps<{ shape: string | undefined }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ apply: [shape: string | undefined] }>()

const MapAreaFilter = defineAsyncComponent(
  async () => (await loadAreaMap()).MapAreaFilter,
)

const { t, template } = useMessages()
const draft = ref<AreaFilterValue>()
const unusable = ref(false)
const area = shallowRef<typeof import('./area-value.ts')>()

// What Apply would send; a value built without `wkt` is simplified here.
const outcome = computed(() =>
  draft.value && area.value ? area.value.wktOfValue(draft.value) : undefined,
)
const simplified = computed(() => outcome.value?.simplified)

watch(open, async (isOpen) => {
  if (!isOpen) return
  draft.value = undefined
  unusable.value = false
  const loaded = await loadAreaMap()
  area.value = loaded
  draft.value = loaded.valueOfWkt(props.shape)
})

function apply() {
  unusable.value = false
  if (!draft.value) {
    emit('apply', undefined)
    open.value = false
    return
  }
  if (!outcome.value) {
    unusable.value = true
    return
  }
  emit('apply', outcome.value.wkt)
  open.value = false
}

// The map fills the `{count}` ... placeholders in itself, so the messages keep them as written.
const labels = computed(() => ({
  map: template('discovery.search.area.map'),
  drawRectangle: template('discovery.search.area.drawRectangle'),
  drawPolygon: template('discovery.search.area.drawPolygon'),
  cancel: template('discovery.search.area.cancel'),
  clear: template('discovery.search.area.clear'),
  coordinates: template('discovery.search.area.coordinates'),
  west: template('discovery.search.area.west'),
  south: template('discovery.search.area.south'),
  east: template('discovery.search.area.east'),
  north: template('discovery.search.area.north'),
  apply: template('discovery.search.area.set'),
  invalidBounds: template('discovery.search.area.invalidBounds'),
  invalidNumber: template('discovery.search.area.invalidNumber'),
  outOfRange: template('discovery.search.area.outOfRange'),
  hintRectangle: template('discovery.search.area.hintRectangle'),
  hintPolygon: template('discovery.search.area.hintPolygon'),
  hintManual: template('discovery.search.area.hintManual'),
  wkt: template('discovery.search.area.wkt'),
  wktHint: template('discovery.search.area.wktHint'),
  applyWkt: template('discovery.search.area.applyWkt'),
  currentView: template('discovery.search.area.currentView'),
  errorEmpty: template('discovery.search.area.errorEmpty'),
  errorSyntax: template('discovery.search.area.errorSyntax'),
  errorUnsupported: template('discovery.search.area.errorUnsupported'),
  errorRange: template('discovery.search.area.errorRange'),
  errorTooFewPositions: template('discovery.search.area.errorTooFewPositions'),
  errorOpenRing: template('discovery.search.area.errorOpenRing'),
  errorSrid: template('discovery.search.area.errorSrid'),
  errorTooManyPolygons: template('discovery.search.area.errorTooManyPolygons'),
  errorTooManyVertices: template('discovery.search.area.errorTooManyVertices'),
  errorTooLong: template('discovery.search.area.errorTooLong'),
  errorCollapsed: template('discovery.search.area.errorCollapsed'),
  announceRectangle: template('discovery.search.area.announceRectangle'),
  announcePolygon: template('discovery.search.area.announcePolygon'),
  announceSimplified: template('discovery.search.area.announceSimplified'),
  announceCleared: template('discovery.search.area.announceCleared'),
  announceInvalid: template('discovery.search.area.announceInvalid'),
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
    <Alert v-if="simplified" tone="info" class="mt-3">
      {{ t('discovery.search.area.simplified', simplified) }}
    </Alert>
    <Alert v-if="unusable" tone="danger" class="mt-3">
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
