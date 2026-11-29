<script setup lang="ts">
import {
  Button,
  DataTable,
  EmptyState,
  Panel,
  StatusIndicator,
  type DataTableColumn,
} from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import {
  useFlowRevision,
  useRevisionDiff,
  revisionPage,
  useRevisions,
  useScriptRevisionSource,
  type RevisionKind,
} from '../../../composables/use-engine.ts'
import PagedList from '../../paging/PagedList.vue'
import { isPastTheEnd } from '../../../api/paging.ts'
import QueryState from '../../QueryState.vue'
import SelectField from '../../form/SelectField.vue'
import CodeView from './CodeView.vue'
import { useShownPage } from '../../../composables/use-paging.ts'
import { useTimes } from './times.ts'
import UnifiedDiff from './UnifiedDiff.vue'

const props = defineProps<{
  kind: RevisionKind
  name: string
  selected?: number
  mode: 'diff' | 'source'
  against?: number
}>()
const asked = defineModel<number>('page', { default: 1 })
const emit = defineEmits<{
  show: [revision: number, mode: 'diff' | 'source']
  'update:against': [revision: number | undefined]
}>()

const { t } = useMessages()
const { when } = useTimes()
const last = ref<number>()
const page = useShownPage({
  page: asked,
  last,
  identity: () => [props.kind, props.name],
})
const history = useRevisions(props.kind, () => props.name, true, page)
const items = computed(() => history.data.value?.items ?? [])
watch(
  () =>
    history.data.value && !history.isPlaceholderData.value
      ? Math.max(1, history.data.value.totalPages)
      : undefined,
  (pages) => {
    last.value = pages
  },
  { immediate: true, flush: 'sync' },
)

const againstChoice = computed({
  get: () => (props.against ? String(props.against) : ''),
  set: (value) => emit('update:against', value ? Number(value) : undefined),
})

// A revision the history does not list (yet) is asked for, not taken for the first one.
const parentless = computed(() => {
  if (props.mode !== 'diff' || props.against) return false
  if (props.selected === 1) return true
  const listed = items.value.find((item) => item.revision === props.selected)
  return listed !== undefined && listed.parentRevision === undefined
})

const diff = useRevisionDiff(
  props.kind,
  () => props.name,
  () =>
    props.mode === 'diff' && !parentless.value ? props.selected : undefined,
  () => props.against,
)
const flowSource = useFlowRevision(
  () => props.name,
  () => props.selected,
  () =>
    props.kind === 'flows' &&
    props.mode === 'source' &&
    Boolean(props.selected),
)
const scriptSource = useScriptRevisionSource(
  () => props.name,
  () =>
    props.kind === 'scripts' && props.mode === 'source'
      ? props.selected
      : undefined,
)
const source = computed(() =>
  props.kind === 'flows'
    ? flowSource.data.value?.content
    : scriptSource.data.value?.content,
)
const sourceQuery = computed(() =>
  props.kind === 'flows' ? flowSource : scriptSource,
)

// The revision compared with stays a choice when it is not on this page.
const againstOptions = computed(() => {
  const listed = items.value
    .filter((item) => item.revision !== props.selected)
    .map((item) => item.revision)
  const revisions =
    props.against && !listed.includes(props.against)
      ? [...listed, props.against]
      : listed
  return [
    { value: '', label: t('backoffice.pipelines.revisions.parent') },
    ...revisions.map((revision) => ({
      value: String(revision),
      label: t('backoffice.pipelines.words.revisionNumber', { revision }),
    })),
  ]
})

const columns = computed<DataTableColumn[]>(() => [
  {
    key: 'revision',
    label: t('backoffice.pipelines.revisions.revision'),
    mobile: 'title',
  },
  { key: 'message', label: t('backoffice.pipelines.revisions.message') },
  { key: 'author', label: t('backoffice.pipelines.revisions.author') },
  { key: 'stored', label: t('backoffice.pipelines.revisions.stored') },
])
const rows = computed(() =>
  items.value.map((item) => ({ ...item, stored: when(item.createdAt) })),
)

function show(revision: number, next: 'diff' | 'source') {
  emit('show', revision, next)
}
</script>

<template>
  <QueryState
    :loading="history.isPending.value || isPastTheEnd(history.data.value)"
    :error="history.error.value"
    @retry="history.refetch()"
  >
    <EmptyState v-if="!items.length">
      {{ t('backoffice.pipelines.revisions.none') }}
    </EmptyState>
    <PagedList
      v-else
      :page="page"
      :page-count="history.data.value?.totalPages ?? 1"
      :total="history.data.value?.total"
      :page-size="revisionPage"
      :name="t('backoffice.pipelines.revisions.caption', { name })"
      :busy="history.isPlaceholderData.value"
      @update:page="asked = $event"
    >
      <DataTable
        :columns="columns"
        :rows="rows"
        row-key="revision"
        :caption="t('backoffice.pipelines.revisions.caption', { name })"
        :actions-label="t('backoffice.pipelines.bindings.actions')"
        actions-class="w-44"
      >
        <template #cell-revision="{ row }">
          <span class="font-mono font-bold">r{{ row.revision }}</span>
          <StatusIndicator v-if="row.active" tone="success">
            {{ t('backoffice.pipelines.revisions.active') }}
          </StatusIndicator>
        </template>
        <template #cell-author="{ row }">
          {{ row.author }}
          <span class="text-caption text-ink-muted block">
            {{ row.writerKind }}
          </span>
        </template>
        <template #actions="{ row }">
          <div class="flex gap-2">
            <Button
              size="xs"
              :aria-label="
                t('backoffice.pipelines.revisions.showDiffOf', {
                  revision: row.revision,
                })
              "
              :aria-pressed="selected === row.revision && mode === 'diff'"
              @click="show(row.revision, 'diff')"
            >
              {{ t('backoffice.pipelines.revisions.diff') }}
            </Button>
            <Button
              size="xs"
              :aria-label="
                t('backoffice.pipelines.revisions.showSourceOf', {
                  revision: row.revision,
                })
              "
              :aria-pressed="selected === row.revision && mode === 'source'"
              @click="show(row.revision, 'source')"
            >
              {{ t('backoffice.pipelines.revisions.source') }}
            </Button>
          </div>
        </template>
      </DataTable>
    </PagedList>
    <Panel
      v-if="selected !== undefined"
      :heading-level="3"
      :title="
        t(
          mode === 'diff'
            ? 'backoffice.pipelines.revisions.diffOf'
            : 'backoffice.pipelines.revisions.sourceOf',
          { revision: selected },
        )
      "
      aria-live="polite"
    >
      <div class="flex flex-col gap-3">
        <template v-if="mode === 'diff'">
          <div class="max-w-xs">
            <SelectField
              v-model="againstChoice"
              :label="t('backoffice.pipelines.revisions.compareWith')"
              :options="againstOptions"
            />
          </div>
          <p v-if="parentless" class="text-body-sm text-ink-muted">
            {{ t('backoffice.pipelines.revisions.first') }}
          </p>
          <QueryState
            v-else
            :loading="diff.isPending.value"
            :error="diff.error.value"
            @retry="diff.refetch()"
          >
            <UnifiedDiff
              v-if="diff.data.value"
              :diff="diff.data.value"
              :label="
                t('backoffice.pipelines.revisions.diffOf', {
                  revision: selected,
                })
              "
            />
          </QueryState>
        </template>
        <QueryState
          v-else
          :loading="sourceQuery.isPending.value"
          :error="sourceQuery.error.value"
          @retry="sourceQuery.refetch()"
        >
          <CodeView
            v-if="source !== undefined"
            :text="source"
            :label="
              t('backoffice.pipelines.revisions.sourceOf', {
                revision: selected,
              })
            "
          />
        </QueryState>
      </div>
    </Panel>
  </QueryState>
</template>
