<script setup lang="ts">
import {
  Alert,
  Button,
  CopyButton,
  EmptyState,
  Panel,
} from '@odh/design-system'
import { useUrlState } from '@odh/design-system/url-state/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { pageSizes } from '../../api/paging.ts'
import { errorText } from '../../api/error-text.ts'
import { runActive } from '../../components/pipelines/engine.ts'
import RunStatus from '../../components/pipelines/RunStatus.vue'
import RunsTable from '../../components/pipelines/RunsTable.vue'
import { useRunFormat } from '../../components/pipelines/use-run-format.ts'
import ListPage from '../../components/ListPage.vue'
import CursorNotices from '../../components/paging/CursorNotices.vue'
import PagedList from '../../components/paging/PagedList.vue'
import QueryState from '../../components/QueryState.vue'
import {
  timeseriesIndexRuns,
  useNewestTimeseriesIndexRun,
  useRebuildTimeseriesIndex,
  useTimeseriesCount,
  useTimeseriesIndexStatus,
} from '../../composables/use-admin.ts'
import { useFlowRunPages } from '../../composables/use-flow-run-pages.ts'
import { useRoles } from '../../composables/use-roles.ts'
import { shortHash } from '../../format.ts'
import { timeseriesIndexUrl } from './timeseries-index.url.ts'

const { t } = useMessages()
const { dateTime, number } = useRunFormat()
const area = 'backoffice.pipelines.timeseriesIndex'

const status = useTimeseriesIndexStatus()
const count = useTimeseriesCount()
const { can } = useRoles()
const canSeeRuns = computed(() => can('pipeline-viewer'))
const canRebuild = computed(() => can('pipeline-operator'))
const url = useUrlState(timeseriesIndexUrl, { router: useRouter() })
const {
  runs,
  items: runItems,
  page,
  limit,
  pageCount,
  walking,
  walkError,
  select,
  firstPage,
  setPageSize,
} = useFlowRunPages(url, timeseriesIndexRuns, canSeeRuns)
const newest = useNewestTimeseriesIndexRun(
  () => (runs.isPlaceholderData.value ? [] : runItems.value),
  page,
  canSeeRuns,
)
const rebuild = useRebuildTimeseriesIndex()
const message = ref('')
const failure = ref('')

const activeRun = computed(() =>
  runActive(newest.value) ? newest.value : undefined,
)

async function rebuildNow() {
  message.value = ''
  failure.value = ''
  try {
    const outcome = await rebuild.mutateAsync()
    message.value =
      outcome.state === 'queued'
        ? t(`${area}.queued`)
        : t(`${area}.alreadyRunning`)
  } catch (error) {
    failure.value = errorText(error, t)
  }
}
</script>

<template>
  <ListPage :title="t(`${area}.title`)" :description="t(`${area}.description`)">
    <template v-if="canRebuild" #actions>
      <Button
        variant="primary"
        :disabled="rebuild.isPending.value"
        @click="rebuildNow"
      >
        {{ t(`${area}.rebuild`) }}
      </Button>
    </template>

    <Panel :title="t(`${area}.statusHeading`)">
      <div class="flex flex-col gap-3">
        <QueryState
          :loading="status.isPending.value"
          :error="status.error.value"
          @retry="status.refetch()"
        >
          <dl
            class="[&_dt]:text-ink-muted [&_dt]:text-body-sm grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-4 [&_dt]:font-bold"
          >
            <div>
              <dt>{{ t(`${area}.lastBuilt`) }}</dt>
              <dd>
                <template v-if="status.data.value">
                  {{ dateTime(status.data.value.projectedAt) }}
                </template>
                <template v-else>{{ t(`${area}.notBuilt`) }}</template>
              </dd>
            </div>
            <div>
              <dt>{{ t(`${area}.series`) }}</dt>
              <dd>
                <span v-if="count.isPending.value">
                  {{ t(`${area}.counting`) }}
                </span>
                <span v-else-if="count.error.value" class="text-danger">
                  {{ errorText(count.error.value, t) }}
                </span>
                <span v-else class="font-mono tabular-nums">{{
                  number(count.data.value ?? 0)
                }}</span>
              </dd>
            </div>
            <div v-if="status.data.value">
              <dt>{{ t(`${area}.inputHash`) }}</dt>
              <dd class="flex flex-wrap items-center gap-2">
                <span
                  class="text-caption font-mono"
                  :title="status.data.value.inputHash"
                  >{{ shortHash(status.data.value.inputHash) }}</span
                >
                <CopyButton
                  :value="status.data.value.inputHash"
                  :label="t(`${area}.copyHash`)"
                  :copied-label="t('backoffice.pipelines.panels.copied')"
                  :failed-label="t('backoffice.pipelines.panels.copyFailed')"
                  variant="secondary"
                />
              </dd>
            </div>
            <div v-if="status.data.value">
              <dt>{{ t(`${area}.job`) }}</dt>
              <dd class="text-caption break-all font-mono">
                {{ status.data.value.jobId }}
              </dd>
            </div>
          </dl>
        </QueryState>
        <p v-if="canSeeRuns && activeRun" class="flex items-center gap-2">
          <RunStatus :status="activeRun.status" />
          {{ t(`${area}.inProgress`, { at: dateTime(activeRun.queuedAt) }) }}
        </p>
        <Alert v-if="failure" tone="danger">{{ failure }}</Alert>
        <Alert v-else-if="message" tone="success">{{ message }}</Alert>
      </div>
    </Panel>

    <Panel v-if="canSeeRuns" :title="t(`${area}.historyHeading`)">
      <QueryState
        :loading="runs.isPending.value"
        :error="runs.error.value"
        @retry="runs.refetch()"
      >
        <EmptyState v-if="!runItems.length">
          {{ t(`${area}.empty`) }}
          <template v-if="page > 1" #action>
            <Button @click="firstPage()">
              {{ t('backoffice.list.pager.first') }}
            </Button>
          </template>
        </EmptyState>
        <PagedList
          v-else
          :page="page"
          :page-size="limit"
          :page-count="pageCount"
          :size-choices="pageSizes"
          :name="t(`${area}.historyHeading`)"
          :busy="runs.isPlaceholderData.value || walking"
          @update:page="select($event)"
          @update:page-size="setPageSize($event)"
        >
          <RunsTable :runs="runItems" :dismissable="false" />
        </PagedList>
      </QueryState>
      <CursorNotices
        :walk-error="walkError"
        :failed="Boolean(runs.error.value)"
        :page="page"
        @first="firstPage()"
      />
    </Panel>
  </ListPage>
</template>
