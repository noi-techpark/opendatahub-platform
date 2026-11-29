<script setup lang="ts" generic="T extends string">
import { Checkbox, FormField } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { errorMessage } from '../../catalog/form-error.ts'
import type { FormError } from '../../catalog/forms.ts'

const model = defineModel<T[]>({ required: true })

const props = withDefaults(
  defineProps<{
    legend: string
    options: { value: T; label: string }[]
    hint?: string
    error?: FormError | string
    required?: boolean
    optional?: boolean
    columns?: boolean
    /** Lays the options out in one wrapping row, for short labels. */
    inline?: boolean
  }>(),
  {
    hint: undefined,
    error: undefined,
    optional: false,
    required: false,
    columns: true,
  },
)

defineSlots<{
  option?(props: { option: { value: T; label: string } }): unknown
}>()

const { t } = useMessages()
const message = computed(() => errorMessage(props.error, t))

function toggle(value: T, checked: boolean) {
  model.value = checked
    ? [...model.value, value]
    : model.value.filter((item) => item !== value)
}
</script>

<template>
  <FormField
    group
    :label="legend"
    :hint="hint"
    :error="message"
    :optional="optional"
    :optional-label="t('backoffice.editor.optional')"
  >
    <div
      :class="
        inline
          ? 'flex flex-wrap gap-x-6 gap-y-2'
          : ['grid gap-x-6 gap-y-2', columns ? 'sm:grid-cols-2' : '']
      "
    >
      <Checkbox
        v-for="option in options"
        :key="option.value"
        :model-value="model.includes(option.value)"
        :emphasize-checked="false"
        @update:model-value="(checked) => toggle(option.value, checked)"
      >
        <slot name="option" :option="option">{{ option.label }}</slot>
      </Checkbox>
    </div>
  </FormField>
</template>
