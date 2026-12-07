<script setup lang="ts">
import { Checkbox, FormField } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, onMounted, ref } from 'vue'
import { useWidgetEnvironment } from '../../composables/use-widget-environment.ts'
import { loadMapCollections } from '../../dashboard/collections.ts'
import type { MapCollection } from '../../dashboard/collections.ts'

const props = defineProps<{
  label: string
  hint?: string
  max: number
}>()

const model = defineModel<string[]>({ required: true })

const { t } = useMessages()
const environment = useWidgetEnvironment()
const collections = ref<MapCollection[]>([])
const state = ref<'loading' | 'ready' | 'error'>('loading')

onMounted(async () => {
  try {
    collections.value = await loadMapCollections(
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
      {{ t('dashboard.options.collectionsLoading') }}
    </p>
    <p
      v-else-if="state === 'error'"
      class="text-body-sm text-danger"
      role="alert"
    >
      {{ t('dashboard.options.collectionsFailed') }}
    </p>
    <p v-else-if="collections.length === 0" class="text-body-sm text-ink-muted">
      {{ t('dashboard.options.collectionsEmpty') }}
    </p>
    <ul v-else class="grid gap-1 sm:grid-cols-2">
      <li v-for="collection in collections" :key="collection.id">
        <Checkbox
          :label="collection.title"
          :model-value="model.includes(collection.id)"
          :disabled="atMax && !model.includes(collection.id)"
          @update:model-value="(on) => toggle(collection.id, on)"
        />
      </li>
    </ul>
  </FormField>
</template>
