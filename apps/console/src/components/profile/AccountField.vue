<script setup lang="ts">
import { FormField, PasswordInput, TextInput } from 'opendatahub-vue-design'

const model = defineModel<string>({ required: true })

withDefaults(
  defineProps<{
    label: string
    error?: string | undefined
    hint?: string | undefined
    type?: 'text' | 'email' | 'password'
    autocomplete?: string
    maxlength?: number
  }>(),
  {
    error: undefined,
    hint: undefined,
    type: 'text',
    autocomplete: 'off',
    maxlength: undefined,
  },
)
</script>

<template>
  <FormField :label="label" :hint="hint" :error="error">
    <template #default="field">
      <PasswordInput
        v-if="type === 'password'"
        v-model="model"
        v-bind="field"
        :autocomplete="autocomplete"
        :invalid="Boolean(error)"
      />
      <TextInput
        v-else
        v-model="model"
        v-bind="field"
        :type="type"
        :autocomplete="autocomplete"
        :maxlength="maxlength"
        :invalid="Boolean(error)"
        size="lg"
      />
    </template>
  </FormField>
</template>
