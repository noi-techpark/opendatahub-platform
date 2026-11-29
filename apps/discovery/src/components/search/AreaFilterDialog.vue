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

const { t } = useMessages()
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

// The map fills these placeholders in itself, so the message keeps them as written.
function keep(...names: string[]) {
  return Object.fromEntries(names.map((name) => [name, `{${name}}`]))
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
  invalidNumber: t('discovery.search.area.invalidNumber'),
  outOfRange: t('discovery.search.area.outOfRange'),
  hintRectangle: t('discovery.search.area.hintRectangle'),
  hintPolygon: t('discovery.search.area.hintPolygon'),
  hintManual: t('discovery.search.area.hintManual'),
  wkt: t('discovery.search.area.wkt'),
  wktHint: t('discovery.search.area.wktHint'),
  applyWkt: t('discovery.search.area.applyWkt'),
  currentView: t('discovery.search.area.currentView'),
  errorEmpty: t('discovery.search.area.errorEmpty'),
  errorSyntax: t('discovery.search.area.errorSyntax'),
  errorUnsupported: t('discovery.search.area.errorUnsupported'),
  errorRange: t('discovery.search.area.errorRange'),
  errorTooFewPositions: t('discovery.search.area.errorTooFewPositions'),
  errorOpenRing: t('discovery.search.area.errorOpenRing'),
  errorSrid: t('discovery.search.area.errorSrid'),
  errorTooManyPolygons: t('discovery.search.area.errorTooManyPolygons'),
  errorTooManyVertices: t('discovery.search.area.errorTooManyVertices'),
  errorTooLong: t('discovery.search.area.errorTooLong'),
  errorCollapsed: t('discovery.search.area.errorCollapsed'),
  announceRectangle: t('discovery.search.area.announceRectangle'),
  announcePolygon: t('discovery.search.area.announcePolygon', keep('count')),
  announceSimplified: t(
    'discovery.search.area.announceSimplified',
    keep('count', 'from'),
  ),
  announceCleared: t('discovery.search.area.announceCleared'),
  announceInvalid: t('discovery.search.area.announceInvalid', keep('reason')),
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
