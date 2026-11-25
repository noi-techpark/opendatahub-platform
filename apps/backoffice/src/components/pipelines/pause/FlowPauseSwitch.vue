<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import type { Binding } from '../../../composables/engine-types.ts'
import {
  useBindings,
  usePauseBindings,
  usePauses,
  useResumeBindings,
} from '../../../composables/use-engine.ts'
import PauseSwitch, { type PauseState } from './PauseSwitch.vue'

// One switch for every binding of a flow: pausing holds the flow for every target.
const props = withDefaults(
  defineProps<{
    flow: string
    // The flow's bindings when the page already has them; otherwise they are asked of the engine.
    bindings?: Binding[]
    caption?: string
    compact?: boolean
  }>(),
  { bindings: undefined, caption: '', compact: false },
)

const { t } = useMessages()
const own = useBindings(
  () => ({ flow: props.flow }),
  () => props.bindings === undefined,
)
const pauses = usePauses()
const pause = usePauseBindings()
const resume = useResumeBindings()

const ids = computed(() =>
  (props.bindings ?? own.data.value ?? [])
    .filter((binding) => binding.flow === props.flow && !binding.orphan)
    .map((binding) => binding.id as string),
)
const holders = computed(() =>
  (pauses.data.value ?? []).filter(
    (item) => item.bindingId && ids.value.includes(item.bindingId),
  ),
)
const state = computed<PauseState>(() => {
  if (!holders.value.length) return 'active'
  return holders.value.length === ids.value.length ? 'paused' : 'mixed'
})
const unavailable = computed(() => {
  if (
    pauses.isPending.value ||
    (props.bindings === undefined && own.isPending.value)
  )
    return t('backoffice.pipelines.pause.flow.loading')
  return ids.value.length ? '' : t('backoffice.pipelines.pause.flow.none')
})
const resumeEffect = computed(() =>
  state.value === 'mixed'
    ? t('backoffice.pipelines.pause.flow.mixed', {
        paused: holders.value.length,
        total: ids.value.length,
      })
    : t('backoffice.pipelines.pause.resumeEffect'),
)
</script>

<template>
  <PauseSwitch
    :state="state"
    :subject="flow"
    :caption="caption"
    :compact="compact"
    :holders="holders"
    :unavailable="unavailable"
    :resume-effect="resumeEffect"
    :effect="t('backoffice.pipelines.pause.flow.effect')"
    :pause="(reason) => pause.mutateAsync({ bindingIds: ids, reason })"
    :resume="
      () =>
        resume.mutateAsync({
          bindingIds: holders.map((item) => item.bindingId!),
        })
    "
  />
</template>
