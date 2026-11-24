<script setup lang="ts">
import { Alert, EmptyState } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { errorText } from '../../api/error-text.ts'
import { useRoles } from '../../composables/use-roles.ts'
import {
  filterFromQuery,
  filterToQuery,
  isDefaultFilter,
  type RunListFilter,
} from '../../composables/engine-filters.ts'
import type { FlowRun } from '../../composables/engine-types.ts'
import {
  useDismissRun,
  useFlowNames,
  useFlowRuns,
} from '../../composables/use-engine.ts'
import ListPage from '../../components/ListPage.vue'
import PauseBanner from '../../components/pipelines/PauseBanner.vue'
import ReasonDialog from '../../components/pipelines/ReasonDialog.vue'
import RunFilters from '../../components/pipelines/RunFilters.vue'
import RunViews from '../../components/pipelines/RunViews.vue'
import RunsTable from '../../components/pipelines/RunsTable.vue'
import LoadMore from '../../components/LoadMore.vue'
import QueryState from '../../components/QueryState.vue'

const { t } = useMessages()
const { can } = useRoles()
const area = 'backoffice.pipelines.runs'

const route = useRoute()
const router = useRouter()
const filter = computed(() => filterFromQuery(route.query))
const runs = useFlowRuns(filter)
const flows = useFlowNames()
const dismiss = useDismissRun()
const dialog = ref<InstanceType<typeof ReasonDialog>>()
const dismissing = ref<FlowRun>()
const message = ref('')

const items = computed(
  () => runs.data.value?.pages.flatMap((page) => page.items) ?? [],
)
const views = computed(() => [
  {
    id: 'attention',
    label: t(`${area}.views.attention`),
    to: { path: '/catalog/pipelines/runs' },
  },
  {
    id: 'all',
    label: t(`${area}.views.all`),
    to: {
      path: '/catalog/pipelines/runs',
      query: filterToQuery({
        ...filterFromQuery({ status: '' }),
        hideDismissed: false,
      }),
    },
  },
])
const activeView = computed(() =>
  isDefaultFilter(filter.value) ? 'attention' : 'all',
)

function apply(next: RunListFilter) {
  void router.replace({ query: filterToQuery(next) })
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
    <RunViews
      :label="t(`${area}.views.label`)"
      :views="views"
      :active="activeView"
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
      </EmptyState>
      <RunsTable v-else :runs="items" @dismiss="ask" />
      <LoadMore
        :has-more="Boolean(runs.hasNextPage.value)"
        :loading="runs.isFetchingNextPage.value"
        @more="runs.fetchNextPage()"
      />
    </QueryState>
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
