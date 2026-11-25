<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import type { EffectiveFlow } from '../../../composables/engine-types.ts'
import {
  useOverrideBinding,
  usePauseBindings,
  usePauses,
  useResumeBindings,
} from '../../../composables/use-engine.ts'
import PauseSwitch, { type PauseState } from './PauseSwitch.vue'

// Pauses one flow for one distribution. A pause belongs to a binding, so the distribution gets an
// override of the binding that applies to it now, and the override is what is paused.
const props = defineProps<{
  distributionId: string
  effective: EffectiveFlow
}>()

const { t } = useMessages()
const override = useOverrideBinding()
const pauses = usePauses()
const pause = usePauseBindings()
const resume = useResumeBindings()

const ownId = computed(
  () => `distribution.${props.effective.flow}.${props.distributionId}`,
)
const state = computed<PauseState>(() =>
  props.effective.pausedBy ? 'paused' : 'active',
)
const ownPaused = computed(() =>
  (props.effective.pausedBindingIds ?? []).includes(ownId.value as never),
)
const holders = computed(() =>
  (pauses.data.value ?? []).filter((item) => item.bindingId === ownId.value),
)
const unavailable = computed(() => {
  const held = props.effective.pausedBy
  if (held && !ownPaused.value)
    return t('backoffice.pipelines.pause.distribution.held', { by: held })
  if (!held && !props.effective.winningBindingId)
    return t('backoffice.pipelines.pause.distribution.none')
  return ''
})
const subject = computed(() =>
  t('backoffice.pipelines.pause.distribution.subject', {
    flow: props.effective.flow,
    distribution: props.distributionId,
  }),
)

async function pauseOwn(reason: string) {
  const winning = props.effective.winningBindingId
  let id = ownId.value
  if (winning !== ownId.value) {
    const created = await override.mutateAsync({
      bindingId: winning!,
      distributionId: props.distributionId,
    })
    id = created.id
  }
  return pause.mutateAsync({ bindingIds: [id], reason })
}
</script>

<template>
  <PauseSwitch
    :state="state"
    :subject="subject"
    compact
    :holders="holders"
    :unavailable="unavailable"
    :effect="t('backoffice.pipelines.pause.distribution.effect')"
    :pause="pauseOwn"
    :resume="() => resume.mutateAsync({ bindingIds: [ownId] })"
  />
</template>
