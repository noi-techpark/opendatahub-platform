<script setup lang="ts">
import { Button, Modal } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import type { FlowRun } from '../../../composables/engine-types.ts'
import { useFlowRun } from '../../../composables/use-engine.ts'
import RunStatus from '../RunStatus.vue'
import { runLink } from '../engine.ts'
import TestRunPanel from '../testrun/TestRunPanel.vue'

export interface TestRunTarget {
  flow: string
  distributionId: string
  revision?: number
}

const { t } = useMessages()
const shown = ref(false)
const target = ref<TestRunTarget>()
const opened = ref(0)
const started = ref<FlowRun>()

const detail = useFlowRun(() => started.value?.id ?? '')
const status = computed(() => (detail.data.value?.run ?? started.value)?.status)
const canvas = computed(() => ({
  path: `/catalog/pipelines/flows/${encodeURIComponent(target.value?.flow ?? '')}/edit`,
  query: { run: started.value?.id ?? '' },
}))
const title = computed(() =>
  target.value
    ? t('backoffice.pipelines.distributionTestRun.titleOf', {
        flow: target.value.flow,
      })
    : t('backoffice.pipelines.distributionTestRun.title'),
)

function open(next: TestRunTarget) {
  target.value = next
  started.value = undefined
  opened.value++
  shown.value = true
}

defineExpose({ open, close: () => (shown.value = false) })
</script>

<template>
  <Modal
    v-model:open="shown"
    size="lg"
    :title="title"
    :close-label="t('common.close')"
  >
    <div class="flex flex-col gap-4" data-testid="test-run-dialog">
      <p v-if="target" class="text-body text-ink-muted">
        {{
          t(
            target.revision
              ? 'backoffice.pipelines.distributionTestRun.describeRevision'
              : 'backoffice.pipelines.distributionTestRun.describe',
            {
              distribution: target.distributionId,
              revision: target.revision ?? 0,
            },
          )
        }}
      </p>
      <div
        v-if="started"
        class="border-line rounded-control flex flex-col gap-2 border p-4"
        role="status"
        data-testid="test-run-result"
      >
        <p class="flex items-center gap-2 font-bold">
          {{ t('backoffice.pipelines.distributionTestRun.started') }}
          <RunStatus v-if="status" :status="status" />
        </p>
        <p class="flex flex-wrap gap-x-4 gap-y-1">
          <RouterLink :to="canvas" class="underline">
            {{ t('backoffice.pipelines.distributionTestRun.openCanvas') }}
          </RouterLink>
          <RouterLink :to="runLink(started.id)" class="underline">
            {{ t('backoffice.pipelines.words.details') }}
          </RouterLink>
        </p>
      </div>
      <TestRunPanel
        v-else-if="target"
        :key="opened"
        compact
        :flow="target.flow"
        target="distribution"
        :distribution="target.distributionId"
        :revision="target.revision"
        @started="started = $event"
      />
    </div>
    <template #footer>
      <Button @click="shown = false">{{ t('common.close') }}</Button>
    </template>
  </Modal>
</template>
