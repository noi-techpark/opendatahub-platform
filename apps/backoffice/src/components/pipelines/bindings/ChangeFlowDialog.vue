<script setup lang="ts">
import { errorText } from '../../../api/error-text.ts'
import { Button, Modal } from 'opendatahub-vue-design'
import type { MessageKey } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, useId, watch } from 'vue'
import type {
  Binding,
  EffectiveFlow,
} from '../../../composables/engine-types.ts'
import {
  useBindings,
  useFlowRevision,
  useOverrideBinding,
  useSaveBinding,
  useSetBindingSchedule,
} from '../../../composables/use-engine.ts'
import {
  bindingInputOf,
  scheduleFromParts,
  scheduleParts,
  scheduleProblem,
  type ScheduleParts,
} from './bindings.ts'
import ParamsForm from './ParamsForm.vue'
import RevisionPin from './RevisionPin.vue'
import ScheduleField from './ScheduleField.vue'
import {
  paramFields,
  paramsToSave,
  paramStates,
  undeclared,
  type ParamStates,
} from './params.ts'

export interface ChangeTarget {
  distributionId: string
  effective: EffectiveFlow
  mode: 'schedule' | 'settings'
}

// Changing one distribution's schedule or settings gives it a binding of its own, made from what
// applies to it now, and edits that: nobody has to know bindings exist.
const emit = defineEmits<{ saved: [text: string] }>()

const { t } = useMessages()
const shown = ref(false)
const id = useId()

function key(name: string) {
  return `backoffice.pipelines.changeFlow.${name}` as MessageKey
}
const target = ref<ChangeTarget>()
const opened = ref(false)
const schedule = ref<ScheduleParts>(scheduleParts(undefined))
const pin = ref('')
const states = ref<ParamStates>({})
const errors = ref<Record<string, string>>({})
const failure = ref('')

const owned = useBindings(
  () => ({
    distributionId: target.value?.distributionId ?? '',
    scope: 'distribution' as const,
  }),
  () => opened.value && Boolean(target.value),
)
const own = computed(() =>
  (owned.data.value ?? []).find(
    (item) => item.flow === target.value?.effective.flow && !item.orphan,
  ),
)
const settings = computed(() => target.value?.mode === 'settings')
const flow = computed(() => target.value?.effective.flow ?? '')

const createOwn = useOverrideBinding()
const save = useSaveBinding()
const setSchedule = useSetBindingSchedule()

const pinNumber = computed(() => (pin.value ? Number(pin.value) : undefined))
const revision = useFlowRevision(
  () => flow.value,
  pinNumber,
  () => opened.value && settings.value,
)
const fields = computed(() =>
  paramFields(revision.data.value?.definition?.params),
)
const ownParams = computed(() => own.value?.params ?? {})
const stale = computed(() => undeclared(fields.value, ownParams.value))
const paramsUnknown = computed(
  () =>
    settings.value &&
    (revision.isPending.value || Boolean(revision.error.value)),
)
const nothingToChange = computed(
  () =>
    owned.isSuccess.value &&
    !own.value &&
    !target.value?.effective.winningBindingId,
)
const saving = computed(
  () =>
    save.isPending.value ||
    setSchedule.isPending.value ||
    createOwn.isPending.value,
)
const title = computed(() =>
  t(key(settings.value ? 'titleSettings' : 'titleSchedule'), {
    flow: flow.value,
  }),
)

function fill() {
  states.value = {
    ...paramStates(
      fields.value,
      ownParams.value,
      target.value?.effective.params,
    ),
    ...states.value,
  }
}
watch(fields, fill)

function open(next: ChangeTarget) {
  target.value = next
  failure.value = ''
  errors.value = {}
  states.value = {}
  const effective = next.effective
  schedule.value = scheduleParts(effective.schedule ?? null)
  pin.value =
    effective.pinned && effective.revision ? String(effective.revision) : ''
  opened.value = true
  createOwn.reset()
  save.reset()
  setSchedule.reset()
  shown.value = true
}

function close() {
  opened.value = false
  shown.value = false
}

watch(shown, (open) => {
  if (!open) opened.value = false
})

async function ensureOwn(): Promise<Binding> {
  if (own.value) return own.value
  const winner = target.value?.effective.winningBindingId
  if (!winner || !target.value) {
    throw new Error(t(key('nothingError')))
  }
  return createOwn.mutateAsync({
    bindingId: winner,
    distributionId: target.value.distributionId,
  })
}

async function submit() {
  failure.value = ''
  if (!target.value) return
  if (!settings.value && scheduleProblem(schedule.value)) return
  if (paramsUnknown.value) return
  try {
    if (settings.value) {
      const built = paramsToSave(
        t,
        Boolean(revision.data.value),
        fields.value,
        states.value,
        ownParams.value,
      )
      errors.value = built.errors
      if (Object.keys(built.errors).length) return
      const binding = await ensureOwn()
      await save.mutateAsync({
        existing: binding,
        binding: bindingInputOf(binding, {
          params: built.params,
          pinnedRevision: pinNumber.value,
        }),
      })
    } else {
      const binding = await ensureOwn()
      await setSchedule.mutateAsync({
        binding,
        schedule: scheduleFromParts(schedule.value) ?? null,
      })
    }
  } catch (error) {
    failure.value = errorText(error, t)
    return
  }
  emit(
    'saved',
    t(key(settings.value ? 'savedSettings' : 'savedSchedule'), {
      flow: flow.value,
      distribution: target.value.distributionId,
    }),
  )
  close()
}

defineExpose({ open, close })
</script>

<template>
  <Modal
    v-model:open="shown"
    size="lg"
    :title="title"
    :close-label="t('common.close')"
  >
    <form
      :id="`${id}-form`"
      class="flex flex-col gap-4"
      novalidate
      data-testid="change-flow-dialog"
      @submit.prevent.stop="submit"
      @keydown.enter="
        ($event.target as HTMLElement).tagName === 'INPUT' &&
        $event.preventDefault()
      "
    >
      <p v-if="target" class="text-body text-ink-muted">
        <span class="font-mono">{{ target.distributionId }}</span>
        {{ t(key(own ? 'hasOwn' : 'getsOwn')) }}
      </p>
      <p v-if="nothingToChange" class="text-body-sm" role="status">
        {{ t(key('nothing')) }}
      </p>
      <template v-else-if="!settings">
        <ScheduleField v-model="schedule" />
      </template>
      <template v-else>
        <RevisionPin v-model="pin" :flow="flow" :hint="t(key('pinHint'))" />
        <fieldset class="flex flex-col gap-2">
          <legend class="mb-1 font-bold">{{ t(key('settings')) }}</legend>
          <p
            v-if="revision.isPending.value"
            class="text-body-sm text-ink-muted"
          >
            {{ t(key('loadingSettings')) }}
          </p>
          <div v-else-if="revision.error.value" class="flex flex-col gap-2">
            <p class="text-body-sm text-danger" role="alert">
              {{ revision.error.value.message }}
            </p>
            <Button size="xs" class="w-fit" @click="revision.refetch()">
              {{ t(key('loadAgain')) }}
            </Button>
          </div>
          <template v-else>
            <p
              v-if="stale.length"
              class="text-body-sm text-warning"
              role="status"
            >
              {{ t(key('notUsed'), { names: stale.join(', ') }) }}
            </p>
            <ParamsForm
              v-model="states"
              :fields="fields"
              :errors="errors"
              :scope-label="t(key('scopeLabel'))"
            />
          </template>
        </fieldset>
      </template>
      <p v-if="failure" class="text-body-sm text-danger" role="alert">
        {{ failure }}
      </p>
    </form>
    <template #footer>
      <Button @click="close">
        {{ nothingToChange ? t('common.close') : t('common.cancel') }}
      </Button>
      <Button
        v-if="!nothingToChange"
        type="submit"
        variant="primary"
        :form="`${id}-form`"
        :disabled="saving || paramsUnknown || (owned.isPending.value && opened)"
        :loading="saving"
      >
        {{ saving ? t(key('saving')) : t('common.save') }}
      </Button>
    </template>
  </Modal>
</template>
