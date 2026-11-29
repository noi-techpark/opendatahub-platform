<script setup lang="ts">
import { Checkbox, FormField } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, onMounted, ref } from 'vue'
import { useWidgetEnvironment } from '../../composables/use-widget-environment.ts'
import { loadMapDatasets } from '../../dashboard/datasets.ts'
import type { MapDataset } from '../../dashboard/datasets.ts'

const props = defineProps<{
  label: string
  hint?: string
  max: number
}>()

const model = defineModel<string[]>({ required: true })

const { t } = useMessages()
const environment = useWidgetEnvironment()
const datasets = ref<MapDataset[]>([])
const state = ref<'loading' | 'ready' | 'error'>('loading')

onMounted(async () => {
  try {
    datasets.value = await loadMapDatasets(
      environment.catalogApiUrl,
      environment.lang.value,
    )
    state.value = 'ready'
  } catch {
    state.value = 'error'
  }
})

const atMax = computed(() => model.value.length >= props.max)

function toggle(id: string, on: boolean) {
  const next = on
    ? [...model.value, id]
    : model.value.filter((entry) => entry !== id)
  model.value = next.slice(0, props.max)
}

const hintText = computed(() =>
  [
    props.hint,
    t('dashboard.options.selected', {
      count: model.value.length,
      max: props.max,
    }),
  ]
    .filter(Boolean)
    .join(' '),
)
</script>

<template>
  <FormField :label="label" :hint="hintText" group>
    <p
      v-if="state === 'loading'"
      class="text-body-sm text-ink-muted"
      role="status"
    >
      {{ t('dashboard.options.datasetsLoading') }}
    </p>
    <p
      v-else-if="state === 'error'"
      class="text-body-sm text-danger"
      role="alert"
    >
      {{ t('dashboard.options.datasetsFailed') }}
    </p>
    <p v-else-if="datasets.length === 0" class="text-body-sm text-ink-muted">
      {{ t('dashboard.options.datasetsEmpty') }}
    </p>
    <ul v-else class="grid gap-1 sm:grid-cols-2">
      <li v-for="dataset in datasets" :key="dataset.id">
        <Checkbox
          :label="dataset.title"
          :model-value="model.includes(dataset.id)"
          :disabled="atMax && !model.includes(dataset.id)"
          @update:model-value="(on) => toggle(dataset.id, on)"
        />
      </li>
    </ul>
  </FormField>
</template>
