<script setup lang="ts">
import type { Options, WidgetSchema } from '@opendatahub/widgets/core'
import { computed } from 'vue'
import OptionField from './OptionField.vue'

const props = defineProps<{
  /** The widget's options schema from its manifest; the form is generated from it. */
  schema: WidgetSchema
}>()

const model = defineModel<Options>({ required: true })

const isSet = (value: unknown) =>
  Array.isArray(value) ? value.length > 0 : value !== undefined && value !== ''

/** What the person can edit: not what only an embedder or a pin sets, and not what a pinned option has taken the place of. */
const fields = computed(() =>
  Object.entries(props.schema.properties).filter(
    ([, child]) =>
      !child['x-hidden'] &&
      !child['x-pinned'] &&
      !(child['x-replaced-by'] && isSet(model.value[child['x-replaced-by']])),
  ),
)

function set(key: string, value: unknown) {
  model.value = { ...model.value, [key]: value }
}
</script>

<template>
  <form class="flex flex-col gap-5" @submit.prevent>
    <OptionField
      v-for="[key, child] in fields"
      :key="key"
      :schema="child"
      :name="key"
      :root="model"
      :model-value="model[key]"
      @update:model-value="(value) => set(key, value)"
    />
  </form>
</template>
