<script setup lang="ts">
import type { Options, WidgetSchema } from '@opendatahub/widgets/core'
import { computed } from 'vue'
import { editableFields } from '../../dashboard/options.ts'
import type { FormPart } from '../../dashboard/options.ts'
import OptionField from './OptionField.vue'

const props = defineProps<{
  /** The widget's options schema from its manifest; the form is generated from it. */
  schema: WidgetSchema
  /** Only the options the schema leaves out of Advanced, or only those it puts there; all without it. */
  part?: FormPart
  /** Options a pin's view owns, which the form does not edit. */
  exclude?: readonly string[]
}>()

const model = defineModel<Options>({ required: true })

const fields = computed(() =>
  editableFields(props.schema, model.value, {
    part: props.part,
    exclude: props.exclude,
  }),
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
