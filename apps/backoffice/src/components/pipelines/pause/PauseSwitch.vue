<script setup lang="ts">
import { errorText } from '../../../api/error-text.ts'
import { Toggle } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useRoles } from '../../../composables/use-roles.ts'
import type { Pause } from '../../../composables/engine-types.ts'
import ConfirmDialog from '../bindings/ConfirmDialog.vue'
import ReasonDialog from '../ReasonDialog.vue'

const { can } = useRoles()
const { t } = useMessages()

export type PauseState = 'active' | 'paused' | 'mixed'

const props = withDefaults(
  defineProps<{
    state: PauseState
    // What the pause stops, in a phrase that reads after "Pause": "content", "all pipelines".
    subject: string
    // The sentence the pause dialog shows under its title.
    effect: string
    // Pauses that hold the subject, for the tooltip.
    holders?: Pause[]
    // Why the switch cannot be used now, shown as its tooltip.
    unavailable?: string
    // The sentence the resume dialog shows under its title.
    resumeEffect?: string
    // Names what the switch controls when the page does not already.
    caption?: string
    // The accessible name of the switch; defaults to the subject followed by "active".
    name?: string
    compact?: boolean
    pause: (reason: string) => Promise<unknown>
    resume: () => Promise<unknown>
  }>(),
  {
    holders: () => [],
    unavailable: '',
    resumeEffect: '',
    caption: '',
    name: '',
    compact: false,
  },
)

const pauseDialog = ref<InstanceType<typeof ReasonDialog>>()
const resumeDialog = ref<InstanceType<typeof ConfirmDialog>>()
const announcement = ref('')
const pending = ref(false)
const failure = ref('')

const canOperate = computed(() => can('pipeline-operator'))
const paused = computed(() => props.state === 'paused')
const mixed = computed(() => props.state === 'mixed')
const off = computed(() => props.state !== 'active')
const stateText = computed(() => {
  if (paused.value) return t('backoffice.pipelines.pause.paused')
  if (mixed.value) return t('backoffice.pipelines.pause.mixed')
  return t('backoffice.pipelines.pause.active')
})
const resumeText = computed(
  () => props.resumeEffect || t('backoffice.pipelines.pause.resumeEffect'),
)

const hint = computed(() => {
  if (!canOperate.value) return t('backoffice.pipelines.pause.needsRole')
  if (props.unavailable) return props.unavailable
  const [first] = props.holders
  if (!first) return undefined
  const text = first.reason
    ? t('backoffice.pipelines.pause.holderReason', {
        by: first.pausedBy,
        reason: first.reason,
      })
    : t('backoffice.pipelines.pause.holder', { by: first.pausedBy })
  return props.holders.length > 1
    ? t('backoffice.pipelines.pause.andMore', {
        text,
        count: props.holders.length - 1,
      })
    : text
})

function toggle() {
  failure.value = ''
  if (props.state === 'active') pauseDialog.value?.open()
  else resumeDialog.value?.open()
}

async function run(action: () => Promise<unknown>, done: string) {
  pending.value = true
  failure.value = ''
  try {
    await action()
  } catch (error) {
    failure.value = errorText(error, t)
    return false
  } finally {
    pending.value = false
  }
  announcement.value = done
  return true
}

async function confirmPause(reason: string) {
  const done = t('backoffice.pipelines.pause.pausedNotice', {
    subject: props.subject,
  })
  if (await run(() => props.pause(reason.trim()), done))
    pauseDialog.value?.close()
}

async function confirmResume() {
  const done = t('backoffice.pipelines.pause.resumedNotice', {
    subject: props.subject,
  })
  if (await run(() => props.resume(), done)) resumeDialog.value?.close()
}
</script>

<template>
  <div class="inline-flex items-center gap-2">
    <span v-if="caption" class="text-body-sm text-ink-muted" aria-hidden="true">
      {{ caption }}
    </span>
    <Toggle
      :model-value="state === 'active'"
      :label="name || t('backoffice.pipelines.pause.switchName', { subject })"
      :aria-checked="mixed ? 'mixed' : state === 'active'"
      :disabled="!canOperate || Boolean(unavailable)"
      :title="hint"
      @update:model-value="toggle"
    />
    <span
      v-if="!compact"
      class="text-body-sm"
      :class="off ? 'text-warning font-semibold' : 'text-ink-muted'"
      aria-hidden="true"
    >
      {{ stateText }}
    </span>
    <span class="sr-only" role="status">{{ announcement }}</span>

    <ReasonDialog
      v-if="canOperate"
      ref="pauseDialog"
      :title="t('backoffice.pipelines.pause.pauseTitle', { subject })"
      :description="effect"
      :confirm-label="t('backoffice.pipelines.pause.pause')"
      :hint="t('backoffice.pipelines.pause.reasonHint')"
      :pending="pending"
      :error="failure"
      @confirm="confirmPause"
    />
    <ConfirmDialog
      v-if="canOperate"
      ref="resumeDialog"
      :title="t('backoffice.pipelines.pause.resumeTitle', { subject })"
      :description="resumeText"
      :confirm-label="t('backoffice.pipelines.pause.resume')"
      variant="primary"
      :pending="pending"
      :error="failure"
      @confirm="confirmResume"
    />
  </div>
</template>
