<script setup lang="ts">
import { Checkbox, Select, Tag, TextInput } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'
import { useId } from 'vue'
import TextArea from '../../form/TextArea.vue'
import {
  defaultText,
  isChoice,
  type ParamField,
  type ParamStates,
} from './params.ts'

const model = defineModel<ParamStates>({ required: true })

withDefaults(
  defineProps<{
    fields: ParamField[]
    errors?: Record<string, string>
    scopeLabel: string
    disabled?: boolean
  }>(),
  { errors: () => ({}), disabled: false },
)

const { t } = useMessages()
const id = useId()

function update(name: string, change: { override?: boolean; text?: string }) {
  model.value = {
    ...model.value,
    [name]: { ...model.value[name]!, ...change },
  }
}

function options(field: ParamField) {
  const values =
    field.type === 'boolean'
      ? ['true', 'false']
      : field.options.map((option) => String(option))
  return values.map((value) => ({ value, label: value }))
}

// Enter in a field must not submit the page's own form.
function keep(event: KeyboardEvent) {
  if ((event.target as HTMLElement).tagName === 'INPUT') event.preventDefault()
}
</script>

<template>
  <div class="flex flex-col gap-3" @keydown.enter="keep">
    <p v-if="!fields.length" class="text-body-sm text-ink-muted">
      {{ t('backoffice.pipelines.bindings.params.none') }}
    </p>
    <div
      v-for="field in fields"
      :key="field.name"
      class="border-line rounded-control flex flex-col gap-2 border p-3"
      :data-param="field.name"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <label :for="`${id}-${field.name}`" class="font-mono font-bold">
          {{ field.name }}
          <Tag tone="muted">{{ field.type }}</Tag>
        </label>
        <Checkbox
          :model-value="model[field.name]?.override"
          :disabled="disabled"
          :emphasize-checked="false"
          @update:model-value="
            (value) => update(field.name, { override: value })
          "
        >
          {{ t('backoffice.pipelines.bindings.params.useDifferent') }}
          <span class="sr-only">
            {{
              t('backoffice.pipelines.bindings.params.useDifferentFor', {
                name: field.name,
                scope: scopeLabel,
              })
            }}
          </span>
        </Checkbox>
      </div>
      <p v-if="field.description" class="text-body-sm text-ink-muted">
        {{ field.description }}
      </p>
      <Select
        v-if="isChoice(field) || field.type === 'boolean'"
        :id="`${id}-${field.name}`"
        :model-value="model[field.name]?.text"
        :label="field.name"
        :options="options(field)"
        block
        :disabled="disabled || !model[field.name]?.override"
        :aria-invalid="Boolean(errors[field.name])"
        @update:model-value="(value) => update(field.name, { text: value })"
      />
      <TextArea
        v-else-if="field.type === 'list' || field.type === 'object'"
        :id="`${id}-${field.name}`"
        :model-value="model[field.name]?.text"
        :disabled="disabled || !model[field.name]?.override"
        :rows="field.type === 'object' ? 4 : 3"
        class="text-body-sm font-mono"
        :invalid="Boolean(errors[field.name])"
        :aria-describedby="`${id}-${field.name}-hint`"
        @update:model-value="(value) => update(field.name, { text: value })"
      />
      <TextInput
        v-else
        :id="`${id}-${field.name}`"
        :model-value="model[field.name]?.text"
        :type="
          field.type === 'integer' || field.type === 'number'
            ? 'number'
            : 'text'
        "
        :step="field.type === 'number' ? 'any' : undefined"
        :disabled="disabled || !model[field.name]?.override"
        :invalid="Boolean(errors[field.name])"
        @update:model-value="
          (value) => update(field.name, { text: String(value) })
        "
      />
      <span
        v-if="field.type === 'list'"
        :id="`${id}-${field.name}-hint`"
        class="text-body-sm text-ink-muted"
      >
        {{
          field.options.length
            ? t('backoffice.pipelines.bindings.params.listAllowed', {
                options: field.options.join(', '),
              })
            : t('backoffice.pipelines.bindings.params.list')
        }}
      </span>
      <span v-if="field.hasDefault" class="text-body-sm text-ink-muted">
        {{ t('backoffice.pipelines.bindings.params.own') }}
        <span class="font-mono">{{
          defaultText(field) || t('backoffice.pipelines.bindings.params.empty')
        }}</span>
      </span>
      <span v-else class="text-body-sm text-ink-muted">
        {{ t('backoffice.pipelines.bindings.params.required') }}
      </span>
      <span
        v-if="errors[field.name]"
        class="text-body-sm text-danger"
        role="alert"
      >
        {{ errors[field.name] }}
      </span>
    </div>
  </div>
</template>
