<script setup lang="ts">
import { Alert, Button, EmptyState } from '@odh/design-system'
import { useUrlState } from '@odh/design-system/url-state/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { errorText } from '../../api/error-text.ts'
import { useRoles } from '../../composables/use-roles.ts'
import {
  defaultFilter,
  isDefaultFilter,
  type RunListFilter,
} from '../../composables/engine-filters.ts'
import type { FlowRun } from '../../composables/engine-types.ts'
import { useDismissRun, useFlowNames } from '../../composables/use-engine.ts'
import { useFlowRunPages } from '../../composables/use-flow-run-pages.ts'
import ListPage from '../../components/ListPage.vue'
import UrlOverflow from '../../components/UrlOverflow.vue'
import PauseBanner from '../../components/pipelines/PauseBanner.vue'
import ReasonDialog from '../../components/pipelines/ReasonDialog.vue'
import RunFilters from '../../components/pipelines/RunFilters.vue'
import RunViews from '../../components/pipelines/RunViews.vue'
import RunsTable from '../../components/pipelines/RunsTable.vue'
import CursorNotices from '../../components/paging/CursorNotices.vue'
import PagedList from '../../components/paging/PagedList.vue'
import QueryState from '../../components/QueryState.vue'
import { pageSizes } from '../../api/paging.ts'
import { runFilter, runsPatch, runsUrl } from './runs.url.ts'

const { t } = useMessages()
const { can } = useRoles()
const area = 'backoffice.pipelines.runs'

const url = useUrlState(runsUrl, { router: useRouter() })
const filter = computed(() => runFilter(url.state.value))
const {
  runs,
  items,
  page,
  limit,
  pageCount,
  walking,
  walkError,
  select,
  firstPage,
  setPageSize,
} = useFlowRunPages(url, filter)
const flows = useFlowNames()
const dismiss = useDismissRun()
const dialog = ref<InstanceType<typeof ReasonDialog>>()
const dismissing = ref<FlowRun>()
const message = ref('')

const views = computed(() => [
  {
    id: 'attention',
    label: t(`${area}.views.attention`),
  },
  {
    id: 'all',
    label: t(`${area}.views.all`),
  },
])
const activeView = computed(() =>
  isDefaultFilter(filter.value) ? 'attention' : 'all',
)

function showView(id: string) {
  if (id === 'attention') {
    url.set(runsPatch(defaultFilter()), { history: 'push' })
    return
  }
  url.set(runsPatch({ ...defaultFilter(), status: [], hideDismissed: false }), {
    history: 'push',
  })
}

function apply(next: RunListFilter) {
  url.set(runsPatch(next), { history: 'push' })
}

function ask(run: FlowRun) {
  dismissing.value = run
  dismiss.reset()
  dialog.value?.open()
}

async function confirm(reason: string) {
  if (!dismissing.value) return
  try {
    await dismiss.mutateAsync({ runId: dismissing.value.id, reason })
  } catch {
    return
  }
  message.value = t(`${area}.dismissed`, { flow: dismissing.value.flow })
  dialog.value?.close()
}
</script>

<template>
  <ListPage
    :title="t('backoffice.pipelines.titles.runs')"
    :description="t(`${area}.description`)"
  >
    <PauseBanner />
    <UrlOverflow :overflow="url.overflow.value" />
    <RunViews
      :label="t(`${area}.views.label`)"
      :views="views"
      :active="activeView"
      @choose="showView"
    />
    <RunFilters
      :model-value="filter"
      :flows="flows.data.value ?? []"
      @update:model-value="apply"
    />
    <Alert v-if="message" tone="success">{{ message }}</Alert>
    <QueryState
      :loading="runs.isPending.value"
      :error="runs.error.value"
      @retry="runs.refetch()"
    >
      <EmptyState v-if="!items.length">
        {{
          isDefaultFilter(filter)
            ? t(`${area}.empty.attention`)
            : t(`${area}.empty.filtered`)
        }}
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
        :name="t('backoffice.pipelines.titles.runs')"
        :busy="runs.isPlaceholderData.value || walking"
        @update:page="select($event)"
        @update:page-size="setPageSize($event)"
      >
        <RunsTable :runs="items" @dismiss="ask" />
      </PagedList>
    </QueryState>
    <CursorNotices
      :walk-error="walkError"
      :failed="Boolean(runs.error.value)"
      :page="page"
      @first="firstPage()"
    />
    <ReasonDialog
      v-if="can('pipeline-operator')"
      ref="dialog"
      :title="t(`${area}.dismiss.title`)"
      :description="t(`${area}.dismiss.description`)"
      :confirm-label="t(`${area}.dismiss.confirm`)"
      :pending="dismiss.isPending.value"
      :error="
        dismiss.error.value ? errorText(dismiss.error.value, t) : undefined
      "
      @confirm="confirm"
    />
  </ListPage>
</template>
