<script setup lang="ts">
import { FormField, TextInput } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { errorMessage } from '../../catalog/form-error.ts'
import type { FormError } from '../../catalog/forms.ts'
import TextArea from './TextArea.vue'

const model = defineModel<string>({ required: true })

const props = withDefaults(
  defineProps<{
    label: string
    error?: FormError | string
    required?: boolean
    hint?: string
    type?: string
    multiline?: boolean
    rows?: number
    mono?: boolean
    optional?: boolean
    readonly?: boolean
    placeholder?: string
    list?: string
  }>(),
  {
    error: undefined,
    hint: '',
    type: 'text',
    multiline: false,
    rows: 3,
    mono: false,
    optional: false,
    required: false,
    readonly: false,
    placeholder: '',
    list: undefined,
  },
)

const { t } = useMessages()
const message = computed(() => errorMessage(props.error, t))
</script>

<template>
  <FormField
    :label="label"
    :hint="hint || undefined"
    :error="message"
    :optional="optional"
    :optional-label="t('backoffice.editor.optional')"
  >
    <template #default="field">
      <TextArea
        v-if="multiline"
        v-model="model"
        v-bind="field"
        :rows="rows"
        :readonly="readonly"
        :required="required"
        :placeholder="placeholder"
        :invalid="Boolean(error)"
        :class="{ 'text-body-sm font-mono': mono }"
      />
      <TextInput
        v-else
        v-model="model"
        v-bind="field"
        :type="type"
        :readonly="readonly"
        :required="required"
        :placeholder="placeholder"
        :list="list"
        :invalid="Boolean(error)"
        :class="{ 'text-body-sm font-mono': mono }"
      />
    </template>
  </FormField>
</template>
