<script setup lang="ts">
import { errorText } from '../../../api/error-text.ts'
import { Alert, Button, Checkbox } from 'opendatahub-vue-design'
import type { MessageKey } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, reactive, ref, watch } from 'vue'
import { natureValues, standardNameValues } from '../../../api/catalog.ts'
import type {
  Binding,
  BindingInput,
  BindingScope,
  FlowTarget,
} from '../../../composables/engine-types.ts'
import {
  useDeleteBinding,
  useFlowRevision,
  useSaveBinding,
} from '../../../composables/use-engine.ts'
import { natureKeys, standardKeys } from '../../../catalog/labels.ts'
import SelectField from '../../form/SelectField.vue'
import TextField from '../../form/TextField.vue'
import {
  scheduleFromParts,
  scheduleParts,
  scheduleProblem,
  type ScheduleParts,
} from './bindings.ts'
import ScheduleField from './ScheduleField.vue'
import ParamsForm from './ParamsForm.vue'
import RevisionPin from './RevisionPin.vue'
import {
  paramFields,
  paramsToSave,
  paramStates,
  undeclared,
  type ParamStates,
} from './params.ts'

// One binding of a flow: the rule, the override or the dataset and catalog entry that makes it run.
// Bindings are resources of their own, so saving and deleting here act at once.
const props = defineProps<{
  flow: string
  target: FlowTarget
  // Undefined creates a binding.
  binding?: Binding
  canAuthor: boolean
}>()
const emit = defineEmits<{
  saved: [binding: Binding]
  deleted: []
  cancel: []
}>()

const { t } = useMessages()
const save = useSaveBinding()
const remove = useDeleteBinding()

function formKey(name: string) {
  return `backoffice.pipelines.bindings.form.${name}` as MessageKey
}

const form = reactive({
  scope: 'rule' as BindingScope,
  standard: '',
  nature: '',
  datasetId: '',
  distributionId: '',
  enabled: true,
  schedule: scheduleParts(undefined) as ScheduleParts,
  pin: '',
})
const states = ref<ParamStates>({})
const errors = ref<Record<string, string>>({})
const failure = ref('')
const confirming = ref(false)

const creating = computed(() => props.binding === undefined)
const scopes = computed(() => {
  if (props.target === 'distribution')
    return [
      { value: 'rule' as const, label: t(words('scope.rule')) },
      { value: 'dataset' as const, label: t(words('scope.dataset')) },
      { value: 'distribution' as const, label: t(words('scope.distribution')) },
    ]
  if (props.target === 'dataset')
    return [
      { value: 'all' as const, label: t(words('everyDataset')) },
      { value: 'dataset' as const, label: t(words('scope.dataset')) },
    ]
  return [{ value: 'all' as const, label: t(words('theCatalog')) }]
})
// A dataset binding of a flow that runs per distribution can cover only some of the dataset's
// distributions, by standard and nature.
const narrowsByMatch = computed(
  () =>
    form.scope === 'rule' ||
    (form.scope === 'dataset' && props.target === 'distribution'),
)
const standardOptions = computed(() => [
  { value: '', label: t(words('anyStandard')) },
  ...standardNameValues.map((value) => ({
    value,
    label: t(standardKeys[value]),
  })),
])
const natureOptions = computed(() => [
  { value: '', label: t(words('anyNature')) },
  ...natureValues.map((value) => ({ value, label: t(natureKeys[value]) })),
])
const pinNumber = computed(() => (form.pin ? Number(form.pin) : undefined))
const revision = useFlowRevision(() => props.flow, pinNumber)
const fields = computed(() =>
  paramFields(revision.data.value?.definition?.params),
)
const ownParams = computed(() => props.binding?.params ?? {})
const stale = computed(() => undeclared(fields.value, ownParams.value))
const paramsUnknown = computed(
  () => revision.isPending.value || Boolean(revision.error.value),
)

function words(name: string) {
  return `backoffice.pipelines.words.${name}` as MessageKey
}

function fill() {
  states.value = {
    ...paramStates(fields.value, ownParams.value),
    ...states.value,
  }
}
watch(fields, fill)

function load(binding: Binding | undefined) {
  form.scope = binding?.scope ?? scopes.value[0]!.value
  form.standard = binding?.match?.standard ?? ''
  form.nature = binding?.match?.nature ?? ''
  form.datasetId = binding?.datasetId ?? ''
  form.distributionId = binding?.distributionId ?? ''
  form.enabled = binding?.enabled ?? true
  form.schedule = scheduleParts(binding?.schedule)
  form.pin = binding?.pinnedRevision ? String(binding.pinnedRevision) : ''
  states.value = {}
  errors.value = {}
  failure.value = ''
  confirming.value = false
  fill()
}
watch(() => props.binding, load, { immediate: true })

function input(params: Record<string, unknown>): BindingInput {
  const schedule = scheduleFromParts(form.schedule) ?? null
  const pins = props.binding?.scriptPins ?? {}
  const match = {
    ...(form.standard ? { standard: form.standard as never } : {}),
    ...(form.nature ? { nature: form.nature as never } : {}),
  }
  return {
    scope: form.scope,
    flow: props.flow,
    ...(narrowsByMatch.value ? { match } : {}),
    ...(form.scope === 'dataset' ? { datasetId: form.datasetId.trim() } : {}),
    ...(form.scope === 'distribution'
      ? { distributionId: form.distributionId.trim() }
      : {}),
    params,
    schedule,
    ...(pinNumber.value ? { pinnedRevision: pinNumber.value } : {}),
    ...(Object.keys(pins).length > 0 ? { scriptPins: pins } : {}),
    enabled: form.enabled,
    ...(props.binding ? { version: props.binding.version } : {}),
  }
}

async function submit() {
  failure.value = ''
  if (form.scope === 'dataset' && !form.datasetId.trim()) {
    failure.value = t(formKey('needDataset'))
    return
  }
  if (form.scope === 'distribution' && !form.distributionId.trim()) {
    failure.value = t(formKey('needDistribution'))
    return
  }
  if (scheduleProblem(form.schedule)) {
    failure.value = t(formKey('fixSchedule'))
    return
  }
  if (paramsUnknown.value) {
    failure.value = t(formKey('waitParams'))
    return
  }
  const built = paramsToSave(
    t,
    Boolean(revision.data.value),
    fields.value,
    states.value,
    ownParams.value,
  )
  errors.value = built.errors
  if (Object.keys(built.errors).length) {
    failure.value = t(formKey('fixParams'))
    return
  }
  try {
    const saved = await save.mutateAsync({
      existing: props.binding,
      binding: input(built.params),
    })
    emit('saved', saved)
  } catch (error) {
    failure.value = errorText(error, t)
  }
}

async function confirmDelete() {
  if (!props.binding) return
  try {
    await remove.mutateAsync(props.binding.id)
    emit('deleted')
  } catch (error) {
    failure.value = errorText(error, t)
  }
}
</script>

<template>
  <form
    class="flex flex-col gap-4"
    :aria-label="creating ? t(formKey('newLabel')) : t(formKey('editLabel'))"
    novalidate
    data-testid="binding-editor"
    @submit.prevent="submit"
  >
    <Alert v-if="failure" tone="danger">{{ failure }}</Alert>
    <fieldset class="flex flex-col gap-3" :disabled="!canAuthor">
      <legend class="text-body mb-1 font-bold">
        {{ t(formKey('appliesTo')) }}
      </legend>
      <SelectField
        v-model="form.scope"
        :label="t(formKey('appliesTo'))"
        :options="scopes"
        :disabled="!creating"
      />
      <TextField
        v-if="form.scope === 'dataset'"
        v-model="form.datasetId"
        :label="t(formKey('dataset'))"
        mono
        required
        :readonly="!creating"
        :hint="t(formKey('datasetHint'))"
      />
      <template v-if="narrowsByMatch">
        <SelectField
          v-model="form.standard"
          :label="t(formKey('standard'))"
          :options="standardOptions"
          :disabled="!creating"
        />
        <SelectField
          v-model="form.nature"
          :label="t(formKey('nature'))"
          :options="natureOptions"
          :disabled="!creating"
          :hint="t(formKey('matchHint'))"
        />
      </template>
      <TextField
        v-if="form.scope === 'distribution'"
        v-model="form.distributionId"
        :label="t(formKey('distribution'))"
        mono
        required
        :readonly="!creating"
        :hint="t(formKey('distributionHint'))"
      />
    </fieldset>
    <fieldset class="flex flex-col gap-3" :disabled="!canAuthor">
      <legend class="text-body mb-1 font-bold">
        {{ t(formKey('behaviour')) }}
      </legend>
      <ScheduleField v-model="form.schedule" :disabled="!canAuthor" />
      <RevisionPin
        v-model="form.pin"
        :flow="flow"
        :hint="t(formKey('pinHint'))"
      />
      <Checkbox v-model="form.enabled" :label="t(formKey('enabled'))" />
    </fieldset>
    <fieldset class="flex flex-col gap-3" :disabled="!canAuthor">
      <legend class="text-body mb-1 font-bold">
        {{ t(formKey('parameters')) }}
      </legend>
      <p v-if="revision.isPending.value" class="text-body-sm text-ink-muted">
        {{ t(formKey('loadingParams')) }}
      </p>
      <p
        v-else-if="revision.error.value"
        class="text-body-sm text-danger"
        role="alert"
      >
        {{ revision.error.value.message }}
      </p>
      <template v-else>
        <p v-if="stale.length" class="text-body-sm text-warning" role="status">
          {{ t(formKey('notDeclared'), { names: stale.join(', ') }) }}
        </p>
        <ParamsForm
          v-model="states"
          :fields="fields"
          :errors="errors"
          :scope-label="t(formKey('thisBinding'))"
          :disabled="!canAuthor"
        />
      </template>
    </fieldset>
    <div v-if="canAuthor" class="flex flex-wrap gap-2">
      <Button
        type="submit"
        variant="primary"
        size="sm"
        :disabled="save.isPending.value || paramsUnknown"
      >
        {{
          save.isPending.value
            ? t(formKey('saving'))
            : creating
              ? t(formKey('create'))
              : t(formKey('save'))
        }}
      </Button>
      <Button size="sm" @click="emit('cancel')">{{
        t('common.cancel')
      }}</Button>
      <Button
        v-if="!creating && !confirming"
        size="sm"
        variant="danger"
        @click="confirming = true"
      >
        {{ t(formKey('deleteBinding')) }}
      </Button>
    </div>
    <div
      v-if="confirming"
      class="border-danger rounded-control text-body-sm flex flex-col gap-2 border p-3"
      role="group"
      :aria-label="t(formKey('deleteGroup'))"
    >
      <p>{{ t(formKey('deleteConfirm'), { id: binding?.id ?? '' }) }}</p>
      <div class="flex gap-2">
        <Button
          size="sm"
          variant="danger"
          :disabled="remove.isPending.value"
          @click="confirmDelete"
        >
          {{ t(formKey('delete')) }}
        </Button>
        <Button size="sm" @click="confirming = false">
          {{ t(formKey('keepIt')) }}
        </Button>
      </div>
    </div>
  </form>
</template>
