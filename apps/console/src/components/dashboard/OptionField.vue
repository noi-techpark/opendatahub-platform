<script setup lang="ts">
import {
  Button,
  Checkbox,
  FormField,
  Select,
  Textarea,
  TextInput,
} from 'opendatahub-vue-design'
import type { OptionSchema, Options } from '@opendatahub/widgets/core'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useOptionText } from '../../composables/use-option-text.ts'
import ChangelogSubjectsControl from './ChangelogSubjectsControl.vue'
import CollectionsControl from './CollectionsControl.vue'
import StationsControl from './StationsControl.vue'

defineOptions({ name: 'OptionField' })

const props = withDefaults(
  defineProps<{
    schema: OptionSchema
    name: string
    /** The options of the whole widget, for controls that depend on another option. */
    root?: Options
    /** The parent's schema lists this property as required. */
    required?: boolean
  }>(),
  { root: () => ({}), required: false },
)

const model = defineModel<unknown>({ required: true })

const { t } = useMessages()
const option = useOptionText()

const label = computed(() => option.label(props.name, props.schema))
const hint = computed(() => option.hint(props.name, props.schema))
const item = computed(() => option.item(props.name, props.schema))
const enumOptions = computed(() =>
  (props.schema.enum ?? []).map((value) => ({
    value,
    label: option.value(props.name, props.schema, value),
  })),
)
const properties = computed(() =>
  Object.entries(props.schema.properties ?? {}).filter(
    ([, child]) => !child['x-hidden'],
  ),
)
const itemProperties = computed(() =>
  Object.entries(props.schema.items?.properties ?? {}).filter(
    ([, child]) => !child['x-hidden'],
  ),
)

const list = computed(() =>
  Array.isArray(model.value) ? (model.value as unknown[]) : [],
)
const strings = computed(() =>
  list.value.filter((entry): entry is string => typeof entry === 'string'),
)
const max = computed(() => props.schema.maxItems ?? Infinity)
const itemOptions = computed(() =>
  (props.schema.items?.enum ?? []).map((value) => ({
    value,
    label: option.value(props.name, props.schema.items ?? {}, value),
  })),
)

function toggleValue(value: string, on: boolean) {
  const others = strings.value.filter((entry) => entry !== value)
  // Ticked values keep the order the schema lists them in, whatever order they were ticked in.
  const next = on ? [...others, value] : others
  model.value = itemOptions.value
    .map((entry) => entry.value)
    .filter((entry) => next.includes(entry))
}
const atMax = computed(() => list.value.length >= max.value)

function setKey(key: string, value: unknown) {
  model.value = { ...(model.value as Record<string, unknown>), [key]: value }
}

function setItem(index: number, value: unknown) {
  model.value = list.value.map((entry, position) =>
    position === index ? value : entry,
  )
}

function addItem() {
  const blank: Record<string, unknown> = {}
  for (const [key, child] of Object.entries(
    props.schema.items?.properties ?? {},
  )) {
    blank[key] =
      child.default !== undefined
        ? structuredClone(child.default)
        : child.type === 'array'
          ? []
          : child.type === 'number' || child.type === 'integer'
            ? undefined
            : ''
  }
  model.value = [...list.value, blank]
}

function removeItem(index: number) {
  model.value = list.value.filter((_, position) => position !== index)
}

const asNumber = (text: string) =>
  text.trim() === '' ? undefined : Number(text)
const csv = computed({
  get: () => list.value.join(', '),
  set: (text: string) => {
    model.value = text
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
  },
})
</script>

<template>
  <FormField
    v-if="schema.type === 'string' && schema.enum"
    v-slot="field"
    :label="label"
    :hint="hint"
  >
    <Select
      v-bind="field"
      :model-value="String(model ?? '')"
      :label="label"
      :options="enumOptions"
      block
      @update:model-value="(value) => (model = value)"
    />
  </FormField>

  <FormField
    v-else-if="schema.type === 'string' && schema['x-control'] === 'textarea'"
    v-slot="field"
    :label="label"
    :hint="hint"
    :optional="!required"
  >
    <Textarea
      v-bind="field"
      :model-value="String(model ?? '')"
      :maxlength="schema.maxLength"
      :rows="4"
      @update:model-value="(value) => (model = value)"
    />
  </FormField>

  <FormField
    v-else-if="schema.type === 'string'"
    v-slot="field"
    :label="label"
    :hint="hint"
    :optional="!required"
  >
    <TextInput
      v-bind="field"
      :model-value="String(model ?? '')"
      :maxlength="schema.maxLength"
      @update:model-value="(value) => (model = value)"
    />
  </FormField>

  <FormField
    v-else-if="schema.type === 'number' || schema.type === 'integer'"
    v-slot="field"
    :label="label"
    :hint="hint"
  >
    <TextInput
      v-bind="field"
      type="number"
      inputmode="decimal"
      :min="schema.minimum"
      :max="schema.maximum"
      :step="schema.type === 'integer' ? 1 : 'any'"
      :model-value="model === undefined || model === null ? '' : String(model)"
      @update:model-value="(value) => (model = asNumber(value))"
    />
  </FormField>

  <Checkbox
    v-else-if="schema.type === 'boolean'"
    :label="label"
    :model-value="Boolean(model)"
    @update:model-value="(value) => (model = value)"
  />

  <CollectionsControl
    v-else-if="schema.type === 'array' && schema['x-control'] === 'collections'"
    :label="label"
    :hint="hint"
    :max="max"
    :model-value="strings"
    @update:model-value="(value) => (model = value)"
  />

  <StationsControl
    v-else-if="schema.type === 'array' && schema['x-control'] === 'stations'"
    :label="label"
    :hint="hint"
    :max="max"
    :station-type="String(root.stationType ?? '')"
    :model-value="strings"
    @update:model-value="(value) => (model = value)"
  />

  <ChangelogSubjectsControl
    v-else-if="
      schema.type === 'array' && schema['x-control'] === 'changelog-subjects'
    "
    :label="label"
    :hint="hint"
    :max="max"
    :model-value="strings"
    @update:model-value="(value) => (model = value)"
  />

  <FormField
    v-else-if="schema.type === 'array' && schema.items?.enum"
    :label="label"
    :hint="hint"
    group
  >
    <ul class="grid gap-1 sm:grid-cols-2">
      <li v-for="entry in itemOptions" :key="entry.value">
        <Checkbox
          :label="entry.label"
          :model-value="strings.includes(entry.value)"
          @update:model-value="(on) => toggleValue(entry.value, on)"
        />
      </li>
    </ul>
  </FormField>

  <FormField
    v-else-if="schema.type === 'array' && schema.items?.type === 'string'"
    v-slot="field"
    :label="label"
    :hint="hint ?? t('dashboard.options.separate')"
    optional
  >
    <TextInput v-bind="field" v-model="csv" />
  </FormField>

  <fieldset
    v-else-if="schema.type === 'array' && schema.items?.type === 'object'"
    class="flex flex-col gap-3"
  >
    <legend class="text-body font-bold">{{ label }}</legend>
    <p v-if="hint" class="text-body-sm text-ink-muted">{{ hint }}</p>
    <div
      v-for="(entry, index) in list"
      :key="index"
      class="rounded-control border-line flex flex-col gap-3 border p-3"
    >
      <div class="flex items-center justify-between gap-2">
        <p class="text-body-sm text-ink-muted font-bold">
          {{ t('dashboard.options.itemNumber', { item, number: index + 1 }) }}
        </p>
        <Button
          variant="ghost"
          size="sm"
          :aria-label="
            t('dashboard.options.remove', { item, number: index + 1 })
          "
          @click="removeItem(index)"
        >
          {{ t('dashboard.options.removeShort') }}
        </Button>
      </div>
      <OptionField
        v-for="[key, child] in itemProperties"
        :key="key"
        :schema="child"
        :name="key"
        :root="root"
        :required="schema.items?.required?.includes(key)"
        :model-value="(entry as Record<string, unknown>)[key]"
        @update:model-value="
          (value) =>
            setItem(index, {
              ...(entry as Record<string, unknown>),
              [key]: value,
            })
        "
      />
    </div>
    <div>
      <Button size="sm" :disabled="atMax" @click="addItem">
        {{ t('dashboard.options.add', { item }) }}
      </Button>
      <span v-if="atMax" class="text-body-sm text-ink-muted ml-3">{{
        t('dashboard.options.upTo', { max })
      }}</span>
    </div>
  </fieldset>

  <fieldset v-else-if="schema.type === 'object'" class="flex flex-col gap-4">
    <legend class="text-body font-bold">{{ label }}</legend>
    <OptionField
      v-for="[key, child] in properties"
      :key="key"
      :schema="child"
      :name="key"
      :root="root"
      :model-value="(model as Record<string, unknown>)?.[key]"
      @update:model-value="(value) => setKey(key, value)"
    />
  </fieldset>
</template>
