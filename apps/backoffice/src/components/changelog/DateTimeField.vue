<script setup lang="ts">
import { Button, DatePicker, FormField } from 'opendatahub-vue-design'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { errorMessage } from '../../catalog/form-error.ts'
import type { FormError } from '../../catalog/forms.ts'

/** An instant as the catalog takes it (ISO, empty when unset), picked in the editor's local time. */
const model = defineModel<string>({ required: true })

const props = defineProps<{
  label: string
  hint?: string
  placeholder?: string
  optional?: boolean
  error?: FormError
  /** Offers a button that empties the field, under this label, while it holds a time. */
  clearLabel?: string
}>()

const { t } = useMessages()
const { current } = useLocale()
const area = 'backoffice.changelog.picker'
const message = computed(() => errorMessage(props.error, t))
const date = computed({
  get: () => (model.value ? new Date(model.value) : undefined),
  set: (value: Date | undefined) => {
    model.value = value ? value.toISOString() : ''
  },
})
</script>

<template>
  <div class="flex flex-col gap-2">
    <FormField
      :label="label"
      :hint="hint"
      :error="message"
      :optional="optional"
      :optional-label="t('backoffice.editor.optional')"
    >
      <template #default="field">
        <DatePicker
          v-bind="field"
          v-model="date"
          with-time
          :locale="current"
          :placeholder="placeholder"
          :dialog-label="label"
          :time-label="t(`${area}.time`)"
          :hour-label="t(`${area}.hour`)"
          :minute-label="t(`${area}.minute`)"
          :apply-label="t(`${area}.apply`)"
          :cancel-label="t('common.cancel')"
          :close-label="t('common.close')"
          :previous-label="t(`${area}.previous`)"
          :next-label="t(`${area}.next`)"
        />
      </template>
    </FormField>
    <div v-if="clearLabel && model">
      <Button size="sm" variant="ghost" @click="model = ''">
        {{ clearLabel }}
      </Button>
    </div>
  </div>
</template>
