<script setup lang="ts">
import { errorText } from '../../api/error-text.ts'
import { Alert, Button } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useRoles } from '../../composables/use-roles.ts'
import { usePauses, useResumeBindings } from '../../composables/use-engine.ts'
import ConfirmDialog from './bindings/ConfirmDialog.vue'
import { idWords } from './bindings/binding-text.ts'
import { useTimes } from './bindings/times.ts'
import { pauseGroups, type PauseGroup } from './engine.ts'

const { can } = useRoles()
const { t } = useMessages()

function errorMessage(error: Error | null) {
  return error ? errorText(error, t) : undefined
}
const { when } = useTimes()

// With `manage`, an operator can resume a pause from here; a flow's pauses are also a switch on
// the flow.
const props = withDefaults(defineProps<{ manage?: boolean }>(), {
  manage: false,
})

const pauses = usePauses()
const resume = useResumeBindings()
const resuming = ref<PauseGroup>()
const dialog = ref<InstanceType<typeof ConfirmDialog>>()
const groups = computed(() => pauseGroups(pauses.data.value ?? []))
const canResume = computed(() => props.manage && can('pipeline-operator'))

function text(group: PauseGroup) {
  const [first] = group.pauses
  if (group.target.global) return t('backoffice.pipelines.pause.banner.global')
  if (group.pauses.length > 1)
    return t('backoffice.pipelines.pause.banner.many', {
      count: group.pauses.length,
      flow: group.flow ?? '',
    })
  return t('backoffice.pipelines.pause.banner.one', {
    flow: first?.flow ?? '',
    binding: idWords(t, first?.bindingId ?? ''),
  })
}

function label(group: PauseGroup) {
  if (group.target.global)
    return t('backoffice.pipelines.pause.banner.labelGlobal')
  const key = group.pauses.length === 1 ? 'labelOne' : 'labelMany'
  return t(`backoffice.pipelines.pause.banner.${key}`, {
    flow: group.flow ?? '',
  })
}

function ask(group: PauseGroup) {
  resuming.value = group
  resume.reset()
  dialog.value?.open()
}

async function confirm() {
  if (!resuming.value) return
  try {
    await resume.mutateAsync(resuming.value.target)
  } catch {
    return
  }
  dialog.value?.close()
}
</script>

<template>
  <Alert
    v-if="groups.length"
    tone="warning"
    :title="t('backoffice.pipelines.pause.banner.title')"
  >
    <ul class="flex flex-col gap-1">
      <li
        v-for="group in groups"
        :key="group.key"
        class="flex flex-wrap items-center gap-x-3 gap-y-1"
      >
        <span>
          {{
            t(
              group.reason
                ? 'backoffice.pipelines.pause.banner.sinceReason'
                : 'backoffice.pipelines.pause.banner.since',
              {
                text: text(group),
                at: when(group.pausedAt),
                by: group.pausedBy,
                reason: group.reason ?? '',
              },
            )
          }}
        </span>
        <RouterLink
          v-if="group.flow"
          :to="{
            path: '/catalog/pipelines/bindings',
            query: { flow: group.flow, paused: '1' },
          }"
          class="text-body-sm font-semibold underline"
        >
          {{ t('backoffice.pipelines.pause.banner.show') }}
          <span class="sr-only">
            {{
              t('backoffice.pipelines.pause.banner.showOf', {
                flow: group.flow,
              })
            }}
          </span>
        </RouterLink>
        <Button
          v-if="canResume"
          size="xs"
          :aria-label="
            t('backoffice.pipelines.pause.banner.resumeLabel', {
              what: label(group),
            })
          "
          @click="ask(group)"
        >
          {{ t('backoffice.pipelines.pause.resume') }}
        </Button>
      </li>
    </ul>
    <p class="mt-1">{{ t('backoffice.pipelines.pause.banner.note') }}</p>
  </Alert>
  <ConfirmDialog
    v-if="canResume"
    ref="dialog"
    :title="
      t('backoffice.pipelines.pause.resumeTitle', {
        subject: resuming ? label(resuming) : '',
      })
    "
    :description="t('backoffice.pipelines.pause.resumeEffect')"
    :confirm-label="t('backoffice.pipelines.pause.resume')"
    variant="primary"
    :pending="resume.isPending.value"
    :error="errorMessage(resume.error.value)"
    @confirm="confirm"
  />
</template>
