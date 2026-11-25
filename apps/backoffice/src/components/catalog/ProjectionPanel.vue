<script setup lang="ts">
import { Alert, Button, EmptyState, Panel } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { errorText } from '../../api/error-text.ts'
import { useProjectionStatus } from '../../composables/use-admin.ts'
import { useRoles } from '../../composables/use-roles.ts'
import { useFlowRuns, useRunFlow } from '../../composables/use-engine.ts'
import { shortHash } from '../../format.ts'
import { runActive } from '../pipelines/engine.ts'
import RunsTable from '../pipelines/RunsTable.vue'
import { useRunFormat } from '../pipelines/use-run-format.ts'
import QueryState from '../QueryState.vue'

const props = defineProps<{ datasetId: string }>()

const { t } = useMessages()
const { dateTime } = useRunFormat()
const area = 'backoffice.pipelines.panels.projection'

const id = computed(() => props.datasetId)
const enabled = computed(() => Boolean(id.value))
const status = useProjectionStatus(id, enabled)
const { can } = useRoles()
const canSeeRuns = computed(() => can('pipeline-viewer'))
const canProject = computed(() => can('pipeline-operator'))
const runs = useFlowRuns(
  () => ({
    flow: 'projection',
    distributionId: '',
    datasetId: id.value,
    trigger: '',
    status: [],
    hideDismissed: false,
    since: 'any',
  }),
  canSeeRuns,
)
const runFlow = useRunFlow()
const message = ref('')
const failure = ref('')

const runItems = computed(
  () => runs.data.value?.pages.flatMap((page) => page.items) ?? [],
)
const busy = computed(
  () => runFlow.isPending.value || runActive(runItems.value[0]),
)

async function project() {
  message.value = ''
  failure.value = ''
  try {
    await runFlow.mutateAsync({
      flow: 'projection',
      datasetId: id.value,
      force: false,
    })
    message.value = t(`${area}.queued`)
  } catch (error) {
    failure.value = errorText(error, t)
  }
}
</script>

<template>
  <div id="projection" class="min-w-0 scroll-mt-4">
    <Panel :title="t(`${area}.title`)">
      <div class="flex min-w-0 flex-col gap-4">
        <p class="text-ink-muted text-body-sm">
          {{ t(`${area}.description`) }}
        </p>
        <QueryState
          :loading="status.isPending.value"
          :error="status.error.value"
          @retry="status.refetch()"
        >
          <div
            class="flex flex-col gap-3 md:flex-row md:items-start md:justify-between"
          >
            <dl
              v-if="status.data.value"
              class="[&_dt]:text-ink-muted [&_dt]:text-body-sm grid gap-x-8 gap-y-3 sm:grid-cols-3 [&_dt]:font-bold"
            >
              <div>
                <dt>{{ t(`${area}.lastProjected`) }}</dt>
                <dd>{{ dateTime(status.data.value.projectedAt) }}</dd>
              </div>
              <div>
                <dt>{{ t(`${area}.inputHash`) }}</dt>
                <dd
                  class="text-caption font-mono"
                  :title="status.data.value.inputHash"
                >
                  {{ shortHash(status.data.value.inputHash) }}
                </dd>
              </div>
              <div>
                <dt>{{ t(`${area}.job`) }}</dt>
                <dd class="text-caption break-all font-mono">
                  {{ status.data.value.jobId }}
                </dd>
              </div>
            </dl>
            <p v-else class="text-ink-muted">{{ t(`${area}.notProjected`) }}</p>
            <Button
              v-if="canProject"
              variant="primary"
              size="sm"
              :disabled="busy"
              @click="project()"
            >
              {{ t(`${area}.projectNow`) }}
            </Button>
          </div>
        </QueryState>
        <Alert v-if="failure" tone="danger">{{ failure }}</Alert>
        <Alert v-else-if="message" tone="success">{{ message }}</Alert>
        <QueryState
          v-if="canSeeRuns"
          :loading="runs.isPending.value"
          :error="runs.error.value"
          @retry="runs.refetch()"
        >
          <EmptyState v-if="!runItems.length">
            {{ t(`${area}.empty`) }}
          </EmptyState>
          <div v-else class="min-w-0 overflow-x-auto">
            <RunsTable :runs="runItems" :dismissable="false" />
          </div>
        </QueryState>
      </div>
    </Panel>
  </div>
</template>
