<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import {
  usePauseBindings,
  usePauses,
  useResumeBindings,
} from '../../../composables/use-engine.ts'
import PauseSwitch from './PauseSwitch.vue'

defineProps<{ compact?: boolean }>()

const { t } = useMessages()
const pauses = usePauses()
const pause = usePauseBindings()
const resume = useResumeBindings()

const global = computed(() =>
  (pauses.data.value ?? []).filter((item) => item.key === 'global'),
)
</script>

<template>
  <PauseSwitch
    :state="global.length ? 'paused' : 'active'"
    :subject="t('backoffice.pipelines.pause.all.subject')"
    :caption="t('backoffice.pipelines.pause.all.caption')"
    :name="t('backoffice.pipelines.pause.all.name')"
    :effect="t('backoffice.pipelines.pause.all.effect')"
    :holders="global"
    :unavailable="
      pauses.isPending.value ? t('backoffice.pipelines.pause.all.loading') : ''
    "
    :compact="compact"
    :pause="(reason) => pause.mutateAsync({ global: true, reason })"
    :resume="() => resume.mutateAsync({ global: true })"
  />
</template>
