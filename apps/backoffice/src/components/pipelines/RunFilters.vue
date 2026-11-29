<script setup lang="ts">
import { Button, Checkbox } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, reactive, watch } from 'vue'
import {
  runStatuses,
  runTriggers,
  sincePresets,
  type RunListFilter,
} from '../../composables/engine-filters.ts'
import CheckboxGroup from '../form/CheckboxGroup.vue'
import SelectField from '../form/SelectField.vue'
import TextField from '../form/TextField.vue'
import { runStatusKeys, triggerKeys } from './engine.ts'

const props = defineProps<{ modelValue: RunListFilter; flows: string[] }>()
const emit = defineEmits<{ 'update:modelValue': [filter: RunListFilter] }>()

const { t } = useMessages()
const area = 'backoffice.pipelines.runs.filters'

const draft = reactive<RunListFilter>({ ...props.modelValue })
watch(
  () => props.modelValue,
  (value) => Object.assign(draft, value, { status: [...value.status] }),
)

const flowOptions = computed(() => [
  { value: '', label: t(`${area}.anyFlow`) },
  ...props.flows.map((name) => ({ value: name, label: name })),
])
const statusOptions = computed(() =>
  runStatuses.map((value) => ({ value, label: t(runStatusKeys[value]) })),
)
const triggerOptions = computed(() => [
  { value: '' as const, label: t(`${area}.anyTrigger`) },
  ...runTriggers.map((value) => ({ value, label: t(triggerKeys[value]) })),
])
const sinceOptions = computed(() =>
  sincePresets.map((preset) => ({
    value: preset.value,
    label: t(preset.label),
  })),
)

function apply() {
  emit('update:modelValue', { ...draft, status: [...draft.status] })
}
</script>

<template>
  <form
    class="border-line rounded-control flex flex-col gap-4 border p-4"
    :aria-label="t(`${area}.label`)"
    @submit.prevent="apply"
  >
    <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
      <SelectField
        v-model="draft.flow"
        :label="t(`${area}.flow`)"
        :options="flowOptions"
      />
      <TextField
        v-model="draft.distributionId"
        :label="t(`${area}.distribution`)"
        mono
        :placeholder="t(`${area}.distributionHint`)"
      />
      <TextField
        v-model="draft.datasetId"
        :label="t(`${area}.dataset`)"
        mono
        :placeholder="t(`${area}.datasetHint`)"
      />
      <SelectField
        v-model="draft.trigger"
        :label="t(`${area}.trigger`)"
        :options="triggerOptions"
      />
      <SelectField
        v-model="draft.since"
        :label="t(`${area}.since`)"
        :options="sinceOptions"
      />
    </div>
    <div class="flex flex-wrap items-start gap-x-10 gap-y-4">
      <CheckboxGroup
        v-model="draft.status"
        :legend="t(`${area}.status`)"
        :options="statusOptions"
        inline
      />
      <div class="self-end">
        <Checkbox
          v-model="draft.hideDismissed"
          :label="t(`${area}.hideDismissed`)"
        />
      </div>
      <Button type="submit" variant="primary" size="sm" class="self-end">
        {{ t(`${area}.apply`) }}
      </Button>
    </div>
  </form>
</template>
