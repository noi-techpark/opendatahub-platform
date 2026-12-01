<script setup lang="ts">
import {
  Alert,
  Button,
  ChoiceChip,
  EmptyState,
  SectionHeading,
} from 'opendatahub-vue-design'
import { Pause, Play, RefreshCw } from '@lucide/vue'
import { useUrlState } from 'opendatahub-vue-design/url-state/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { errorText } from '../../api/error-text.ts'
import {
  queuesInterval,
  useEngineQueues,
} from '../../composables/use-engine-queues.ts'
import ListPage from '../../components/ListPage.vue'
import QueryState from '../../components/QueryState.vue'
import UrlOverflow from '../../components/UrlOverflow.vue'
import DatabasePoolsTable from '../../components/pipelines/queues/DatabasePoolsTable.vue'
import FlowQueuesTable from '../../components/pipelines/queues/FlowQueuesTable.vue'
import QueueTotals from '../../components/pipelines/queues/QueueTotals.vue'
import StepPoolsTable from '../../components/pipelines/queues/StepPoolsTable.vue'
import {
  backlogged,
  nextSort,
  sortQueues,
  type QueueSortKey,
} from '../../components/pipelines/queues/queues.ts'
import { useQueueFormat } from '../../components/pipelines/queues/use-queue-format.ts'
import { queuesUrl } from './queues.url.ts'

const { t } = useMessages()
const { clock } = useQueueFormat()
const area = 'backoffice.pipelines.queues'

const url = useUrlState(queuesUrl, { router: useRouter() })
const live = computed(() => url.state.value.live)
const sort = computed(() => ({
  key: url.state.value.sort,
  order: url.state.value.order,
}))
const backlogOnly = computed(() => url.state.value.backlog)

const queues = useEngineQueues(live)
const data = computed(() => queues.data.value)
// The first read failing leaves nothing to show; a later one leaves the last answer, now stale.
const firstError = computed(() => (data.value ? null : queues.error.value))
const stale = computed(() => Boolean(data.value && queues.error.value))

const flows = computed(() => data.value?.flows ?? [])
const backlogCount = computed(() => backlogged(flows.value).length)
const rows = computed(() =>
  sortQueues(
    backlogOnly.value ? backlogged(flows.value) : flows.value,
    sort.value,
  ),
)

function sortBy(key: QueueSortKey) {
  const next = nextSort(sort.value, key)
  url.set({ sort: next.key, order: next.order })
}

function toggleLive() {
  const resuming = !live.value
  url.set({ live: resuming })
  if (resuming) void queues.refetch()
}
</script>

<template>
  <ListPage
    :title="t('backoffice.pipelines.titles.queues')"
    :description="t(`${area}.description`)"
  >
    <template #actions>
      <span class="text-body-sm text-ink-muted">
        {{
          live
            ? t(`${area}.refresh.live`, { seconds: queuesInterval / 1000 })
            : t(`${area}.refresh.paused`)
        }}
      </span>
      <Button size="sm" @click="toggleLive">
        <template #leading>
          <Pause v-if="live" class="size-4" aria-hidden="true" />
          <Play v-else class="size-4" aria-hidden="true" />
        </template>
        {{ live ? t(`${area}.refresh.pause`) : t(`${area}.refresh.resume`) }}
      </Button>
      <!-- Busy without `loading`: that disables the button every interval and drops its focus. -->
      <Button
        size="sm"
        variant="ghost"
        :aria-busy="queues.isFetching.value"
        @click="queues.refetch()"
      >
        <template #leading>
          <RefreshCw
            class="size-4 motion-reduce:animate-none"
            :class="{ 'animate-spin': queues.isFetching.value }"
            aria-hidden="true"
          />
        </template>
        {{ t(`${area}.refresh.now`) }}
      </Button>
    </template>
    <UrlOverflow :overflow="url.overflow.value" />
    <QueryState
      :loading="queues.isPending.value"
      :error="firstError"
      @retry="queues.refetch()"
    >
      <template v-if="data">
        <Alert v-if="stale" tone="warning" :title="t(`${area}.stale.title`)">
          {{
            t(`${area}.stale.detail`, {
              time: clock(data.generatedAt),
              error: errorText(queues.error.value, t),
            })
          }}
        </Alert>
        <QueueTotals :queues="data" />
        <section
          class="flex flex-col gap-3"
          aria-labelledby="queues-flows-heading"
        >
          <SectionHeading
            :title="t(`${area}.flows.title`)"
            :description="t(`${area}.flows.description`)"
            heading-id="queues-flows-heading"
          />
          <div
            v-if="flows.length"
            role="group"
            :aria-label="t(`${area}.flows.filter`)"
            class="flex flex-wrap gap-2"
          >
            <ChoiceChip
              :selected="backlogOnly"
              @update:selected="url.set({ backlog: $event })"
            >
              {{ t(`${area}.flows.backlogOnly`, { count: backlogCount }) }}
            </ChoiceChip>
          </div>
          <EmptyState v-if="!flows.length">{{
            t(`${area}.flows.empty`)
          }}</EmptyState>
          <EmptyState v-else-if="!rows.length">{{
            t(`${area}.flows.noBacklog`)
          }}</EmptyState>
          <FlowQueuesTable v-else :queues="rows" :sort="sort" @sort="sortBy" />
        </section>
        <section
          class="flex flex-col gap-3"
          aria-labelledby="queues-steps-heading"
        >
          <SectionHeading
            :title="t(`${area}.steps.title`)"
            :description="t(`${area}.steps.description`)"
            heading-id="queues-steps-heading"
          />
          <StepPoolsTable :pools="data.stepPools" />
        </section>
        <section
          class="flex flex-col gap-3"
          aria-labelledby="queues-database-heading"
        >
          <SectionHeading
            :title="t(`${area}.database.title`)"
            :description="t(`${area}.database.description`)"
            heading-id="queues-database-heading"
          />
          <DatabasePoolsTable :pools="data.databasePools" />
        </section>
      </template>
    </QueryState>
  </ListPage>
</template>
