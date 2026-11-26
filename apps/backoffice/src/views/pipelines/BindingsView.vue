<script setup lang="ts">
import { errorText } from '../../api/error-text.ts'
import {
  Alert,
  Button,
  ChoiceChip,
  EmptyState,
  SearchBar,
} from '@odh/design-system'
import { useUrlState } from '@odh/design-system/url-state/vue'
import type { MessageKey } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useRoles } from '../../composables/use-roles.ts'
import {
  useBindings,
  useDeleteBinding,
  useFlows,
  usePauseBindings,
  useResumeBindings,
} from '../../composables/use-engine.ts'
import ListPage from '../../components/ListPage.vue'
import UrlOverflow from '../../components/UrlOverflow.vue'
import CheckboxGroup from '../../components/form/CheckboxGroup.vue'
import SelectField from '../../components/form/SelectField.vue'
import BindingsTable from '../../components/pipelines/bindings/BindingsTable.vue'
import ConfirmDialog from '../../components/pipelines/bindings/ConfirmDialog.vue'
import {
  bindingName,
  isFiltered,
  matchesFilter,
  scopeChoices,
  serverFilter,
  sortBindings,
} from '../../components/pipelines/bindings/bindings-list.ts'
import PauseBanner from '../../components/pipelines/PauseBanner.vue'
import ReasonDialog from '../../components/pipelines/ReasonDialog.vue'
import AllPipelinesSwitch from '../../components/pipelines/pause/AllPipelinesSwitch.vue'
import { runStatuses } from '../../composables/engine-filters.ts'
import type { Binding } from '../../composables/engine-types.ts'
import PagedList from '../../components/paging/PagedList.vue'
import QueryState from '../../components/QueryState.vue'
import { lastPage, pageSizes, slicePage } from '../../api/paging.ts'
import { useLastPageGuard } from '../../composables/use-paging.ts'
import { pageSizeOf } from '../paging.url.ts'
import {
  bindingsFilter,
  bindingsUrl,
  type BindingsUrlState,
} from './bindings.url.ts'

const { can } = useRoles()
const { t } = useMessages()

function errorMessage(error: Error | null) {
  return error ? errorText(error, t) : undefined
}

function key(name: string) {
  return `backoffice.pipelines.bindings.page.${name}` as MessageKey
}

const router = useRouter()
const canAuthor = computed(() => can('pipeline-author'))
const canOperate = computed(() => can('pipeline-operator'))

const url = useUrlState(bindingsUrl, { router })
const filter = computed(() => bindingsFilter(url.state.value))
const flows = useFlows()
const bindings = useBindings(() => serverFilter(filter.value))
const pause = usePauseBindings()
const resume = useResumeBindings()
const remove = useDeleteBinding()

const selected = ref<string[]>([])
const message = ref('')
const pauseDialog = ref<InstanceType<typeof ReasonDialog>>()
const resumeDialog = ref<InstanceType<typeof ConfirmDialog>>()
const deleteDialog = ref<InstanceType<typeof ConfirmDialog>>()
const deleting = ref<Binding>()

const rows = computed(() =>
  sortBindings(
    (bindings.data.value ?? []).filter((binding) =>
      matchesFilter(t, binding, filter.value, flows.data.value ?? []),
    ),
  ),
)
const page = computed(() => url.state.value.page)
const pageSize = computed(() => pageSizeOf(url.state.value))
const visible = computed(() =>
  slicePage(rows.value, page.value, pageSize.value),
)
useLastPageGuard({
  page,
  last: () =>
    bindings.data.value
      ? lastPage(rows.value.length, pageSize.value)
      : undefined,
  goTo: (last) => url.set({ page: last }, { history: 'replace' }),
})

// A change of what the list shows starts it again at the first page.
function change(patch: Partial<BindingsUrlState>) {
  url.set({ ...patch, page: 1 })
}
const flowOptions = computed(() =>
  (flows.data.value ?? []).map((flow) => ({
    value: flow.name,
    label: flow.name,
  })),
)
const statusOptions = computed(() =>
  runStatuses.map((value) => ({
    value,
    label: t(`backoffice.pipelines.status.run.${value}` as MessageKey),
  })),
)
const scopes = computed(() => scopeChoices(t))
const title = computed(() =>
  filter.value.flows.length === 1
    ? t(key('titleOf'), { flow: filter.value.flows[0] })
    : t('backoffice.pipelines.titles.bindings'),
)
const newLink = computed(() => ({
  path: '/catalog/pipelines/bindings/new',
  ...(filter.value.flows.length === 1
    ? { query: { flow: filter.value.flows[0]! } }
    : {}),
}))

// A selection holds only what is on screen, so a bulk action never reaches a row out of sight.
watch(visible, (list) => {
  const shown = new Set(list.map((binding) => binding.id))
  selected.value = selected.value.filter((id) => shown.has(id))
})

const selectedTitle = computed(() =>
  t(key(selected.value.length === 1 ? 'oneSelected' : 'manySelected'), {
    count: selected.value.length,
  }),
)

function note(text: string) {
  message.value = text
}

function askPause() {
  pause.reset()
  pauseDialog.value?.open()
}

function askResume() {
  resume.reset()
  resumeDialog.value?.open()
}

async function pauseSelected(reason: string) {
  const ids = [...selected.value]
  try {
    await pause.mutateAsync({ bindingIds: ids, reason: reason.trim() })
  } catch {
    return
  }
  note(
    t(key(ids.length === 1 ? 'pausedOne' : 'pausedMany'), {
      count: ids.length,
    }),
  )
  selected.value = []
  pauseDialog.value?.close()
}

async function resumeSelected() {
  const ids = [...selected.value]
  try {
    await resume.mutateAsync({ bindingIds: ids })
  } catch {
    return
  }
  note(
    t(key(ids.length === 1 ? 'resumedOne' : 'resumedMany'), {
      count: ids.length,
    }),
  )
  selected.value = []
  resumeDialog.value?.close()
}

function askDelete(binding: Binding) {
  deleting.value = binding
  remove.reset()
  deleteDialog.value?.open()
}

async function confirmDelete() {
  if (!deleting.value) return
  const id = deleting.value.id
  const name = bindingName(t, deleting.value, flows.data.value ?? [])
  try {
    await remove.mutateAsync(id)
  } catch {
    return
  }
  note(t(key('deleted'), { name }))
  selected.value = selected.value.filter((item) => item !== id)
  deleteDialog.value?.close()
}
</script>

<template>
  <ListPage :title="title" :description="t(key('description'))">
    <template #actions>
      <AllPipelinesSwitch />
      <Button
        v-if="canAuthor"
        variant="primary"
        :href="router.resolve(newLink).fullPath"
      >
        {{ t(key('new')) }}
      </Button>
    </template>
    <PauseBanner manage />
    <UrlOverflow :overflow="url.overflow.value" />
    <p class="text-body-sm text-ink-muted" data-testid="precedence">
      {{ t(key('precedence')) }}
    </p>
    <div
      class="border-line rounded-control flex flex-col gap-4 border p-4"
      role="search"
      :aria-label="t(key('filter'))"
    >
      <SearchBar
        :query="filter.q"
        :placeholder="t(key('searchPlaceholder'))"
        :input-label="t(key('search'))"
        :submit-label="t('backoffice.list.search')"
        @update:query="change({ q: $event })"
      />
      <div class="grid items-start gap-4 md:grid-cols-2">
        <SelectField
          :model-value="filter.scope"
          :label="t(key('scope'))"
          :options="scopes"
          @update:model-value="change({ scope: $event || undefined })"
        />
        <div class="flex md:pt-7">
          <ChoiceChip
            :selected="filter.paused"
            @update:selected="change({ paused: $event })"
          >
            {{ t(key('pausedOnly')) }}
          </ChoiceChip>
        </div>
      </div>
      <div class="grid gap-4 md:grid-cols-2">
        <CheckboxGroup
          :model-value="filter.flows"
          :legend="t(key('flows'))"
          :options="flowOptions"
          @update:model-value="change({ flow: $event })"
        />
        <CheckboxGroup
          :model-value="filter.status"
          :legend="t(key('lastRun'))"
          :options="statusOptions"
          @update:model-value="change({ status: $event })"
        />
      </div>
      <div v-if="isFiltered(filter)">
        <Button size="sm" @click="url.reset()">
          {{ t(key('clear')) }}
        </Button>
      </div>
    </div>

    <Alert v-if="message" tone="success">{{ message }}</Alert>

    <div
      v-if="selected.length && canOperate"
      class="border-line-strong bg-surface-muted rounded-control flex flex-wrap items-center gap-3 border px-4 py-2"
      role="region"
      :aria-label="t(key('bulk'))"
      data-testid="bulk-bar"
    >
      <span class="font-bold">{{ selectedTitle }}</span>
      <Button size="sm" @click="askPause">{{ t(key('pauseSelected')) }}</Button>
      <Button size="sm" @click="askResume">{{
        t(key('resumeSelected'))
      }}</Button>
      <Button size="sm" @click="selected = []">{{
        t(key('clearSelection'))
      }}</Button>
    </div>

    <QueryState
      :loading="bindings.isPending.value"
      :error="bindings.error.value"
      @retry="bindings.refetch()"
    >
      <p class="text-body-sm text-ink-muted" data-testid="summary">
        {{
          t(key(rows.length === 1 ? 'countOne' : 'countMany'), {
            count: rows.length,
          })
        }}
      </p>
      <EmptyState v-if="!rows.length">{{ t(key('noMatch')) }}</EmptyState>
      <PagedList
        v-else
        :page="page"
        :page-size="pageSize"
        :page-count="lastPage(rows.length, pageSize)"
        :total="rows.length"
        :size-choices="pageSizes"
        :name="t('backoffice.pipelines.titles.bindings')"
        @update:page="url.set({ page: $event })"
        @update:page-size="url.set({ pagesize: String($event), page: 1 })"
      >
        <BindingsTable
          v-model:selected="selected"
          :bindings="visible"
          :flows="flows.data.value ?? []"
          :caption="t('backoffice.pipelines.titles.bindings')"
          :can-author="canAuthor"
          @remove="askDelete"
        />
      </PagedList>
    </QueryState>

    <ReasonDialog
      v-if="canOperate"
      ref="pauseDialog"
      :title="
        t(key(selected.length === 1 ? 'pauseTitleOne' : 'pauseTitleMany'), {
          count: selected.length,
        })
      "
      :description="t(key('pauseDescription'))"
      :confirm-label="t('backoffice.pipelines.pause.pause')"
      :hint="t('backoffice.pipelines.pause.reasonHint')"
      :pending="pause.isPending.value"
      :error="errorMessage(pause.error.value)"
      @confirm="pauseSelected"
    />
    <ConfirmDialog
      v-if="canOperate"
      ref="resumeDialog"
      :title="
        t(key(selected.length === 1 ? 'resumeTitleOne' : 'resumeTitleMany'), {
          count: selected.length,
        })
      "
      :description="t(key('resumeDescription'))"
      :confirm-label="t('backoffice.pipelines.pause.resume')"
      variant="primary"
      :pending="resume.isPending.value"
      :error="errorMessage(resume.error.value)"
      @confirm="resumeSelected"
    />
    <ConfirmDialog
      v-if="canAuthor"
      ref="deleteDialog"
      :title="
        t(key('deleteTitle'), {
          name: deleting
            ? bindingName(t, deleting, flows.data.value ?? [])
            : '',
        })
      "
      :description="t(key('deleteDescription'))"
      :confirm-label="t('backoffice.pipelines.bindings.table.delete')"
      :pending="remove.isPending.value"
      :error="errorMessage(remove.error.value)"
      @confirm="confirmDelete"
    />
  </ListPage>
</template>
