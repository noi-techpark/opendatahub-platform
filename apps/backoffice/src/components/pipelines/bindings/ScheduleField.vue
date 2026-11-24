<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import SelectField from '../../form/SelectField.vue'
import TextField from '../../form/TextField.vue'
import {
  scheduleProblem,
  type ScheduleParts,
  type ScheduleUnit,
} from './bindings.ts'

// A binding runs at an interval, or only when started by hand or after another run.
const model = defineModel<ScheduleParts>({ required: true })

withDefaults(defineProps<{ disabled?: boolean }>(), { disabled: false })

const { t } = useMessages()

const modes = computed(() => [
  { value: 'every', label: t('backoffice.pipelines.bindings.schedule.every') },
  { value: 'manual', label: t('backoffice.pipelines.words.manualOnly') },
])
const units = computed(() => [
  { value: 'minutes', label: t('backoffice.pipelines.words.unit.minutes') },
  { value: 'hours', label: t('backoffice.pipelines.words.unit.hours') },
  { value: 'days', label: t('backoffice.pipelines.words.unit.days') },
])

const mode = computed({
  get: () => model.value.mode,
  set: (value) => {
    model.value = { ...model.value, mode: value as ScheduleParts['mode'] }
  },
})
const count = computed({
  get: () => model.value.count,
  set: (value) => {
    model.value = { ...model.value, count: String(value) }
  },
})
const unit = computed({
  get: () => model.value.unit,
  set: (value) => {
    model.value = { ...model.value, unit: value as ScheduleUnit }
  },
})
const problem = computed(() => {
  const key = scheduleProblem(model.value)
  return key ? t(key) : ''
})
</script>

<template>
  <fieldset
    class="grid gap-3 sm:grid-cols-[minmax(10rem,1fr)_6rem_8rem]"
    :disabled="disabled"
  >
    <legend class="sr-only">
      {{ t('backoffice.pipelines.bindings.schedule.label') }}
    </legend>
    <SelectField
      v-model="mode"
      :label="t('backoffice.pipelines.bindings.schedule.label')"
      :options="modes"
      :hint="t('backoffice.pipelines.bindings.schedule.hint')"
      :disabled="disabled"
    />
    <template v-if="model.mode === 'every'">
      <TextField
        v-model="count"
        :label="t('backoffice.pipelines.bindings.schedule.count')"
        type="number"
        :error="problem"
      />
      <SelectField
        v-model="unit"
        :label="t('backoffice.pipelines.bindings.schedule.unit')"
        :options="units"
        :disabled="disabled"
      />
    </template>
  </fieldset>
</template>
