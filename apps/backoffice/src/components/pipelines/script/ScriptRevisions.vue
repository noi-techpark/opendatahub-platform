<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  revisionPage,
  useRevisions,
  useScriptRevisionSource,
} from '../../../composables/use-engine.ts'
import {
  Button,
  DataTable,
  EmptyState,
  Panel,
  StatusIndicator,
  type DataTableColumn,
} from 'opendatahub-vue-design'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import PagedList from '../../paging/PagedList.vue'
import QueryState from '../../QueryState.vue'
import SelectField from '../../form/SelectField.vue'
import DiffPane from './DiffPane.vue'

const props = defineProps<{ name: string; canAuthor: boolean }>()
const emit = defineEmits<{
  restore: [input: { revision: number; content: string }]
  activate: [revision: number]
}>()

const { t } = useMessages()
const { current } = useLocale()

const page = ref(1)
watch(
  () => props.name,
  () => {
    page.value = 1
  },
)
const history = useRevisions('scripts', () => props.name, true, page)
const items = computed(() => history.data.value?.items ?? [])

const from = ref('')
const to = ref('')
const fromNumber = computed(() => (from.value ? Number(from.value) : undefined))
const toNumber = computed(() => (to.value ? Number(to.value) : undefined))
const older = useScriptRevisionSource(() => props.name, fromNumber)
const newer = useScriptRevisionSource(() => props.name, toNumber)
const comparing = computed(
  () =>
    fromNumber.value !== undefined &&
    toNumber.value !== undefined &&
    fromNumber.value !== toNumber.value,
)

// A revision picked on another page stays in the choices.
const chosenElsewhere = computed(() => {
  const listed = new Set(items.value.map((item) => String(item.revision)))
  return [...new Set([from.value, to.value])].filter(
    (value) => value && !listed.has(value),
  )
})
const options = computed(() => [
  {
    value: '',
    label: t('backoffice.pipelines.scriptEditor.revisions.choose'),
  },
  ...items.value.map((item) => ({
    value: String(item.revision),
    label: t('backoffice.pipelines.scriptEditor.revisions.option', {
      revision: item.revision,
      message: item.message,
    }),
  })),
  ...chosenElsewhere.value.map((revision) => ({
    value: revision,
    label: t('backoffice.pipelines.words.revisionNumber', { revision }),
  })),
])

const columns = computed<DataTableColumn[]>(() => [
  {
    key: 'revision',
    label: t('backoffice.pipelines.scriptEditor.revisions.revision'),
    class: 'w-32',
    mobile: 'title',
  },
  {
    key: 'message',
    label: t('backoffice.pipelines.scriptEditor.revisions.message'),
    mobile: 'field',
  },
  {
    key: 'author',
    label: t('backoffice.pipelines.scriptEditor.revisions.author'),
    class: 'w-40',
    mobile: 'field',
  },
  {
    key: 'createdAt',
    label: t('backoffice.pipelines.scriptEditor.revisions.created'),
    class: 'w-52',
    mobile: 'field',
  },
])

const rows = computed(() => items.value.map((item) => ({ ...item })))

const dateTime = computed(
  () =>
    new Intl.DateTimeFormat(current.value, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'UTC',
      timeZoneName: 'short',
    }),
)

function stored(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : dateTime.value.format(date)
}

function compare(revision: number, parent: number | undefined) {
  to.value = String(revision)
  from.value = parent ? String(parent) : ''
}

function retry() {
  void older.refetch()
  void newer.refetch()
}

const restoring = ref<number>()
const wanted = useScriptRevisionSource(() => props.name, restoring)
watch(
  () => wanted.data.value,
  (revision) => {
    if (!revision || revision.revision !== restoring.value) return
    emit('restore', { revision: revision.revision, content: revision.content })
    restoring.value = undefined
  },
)
</script>

<template>
  <QueryState
    :loading="history.isPending.value"
    :error="history.error.value"
    @retry="history.refetch()"
  >
    <EmptyState v-if="!items.length">
      {{ t('backoffice.pipelines.scriptEditor.revisions.empty') }}
    </EmptyState>
    <PagedList
      v-else
      v-model:page="page"
      :page-count="history.data.value?.totalPages ?? 1"
      :total="history.data.value?.total"
      :page-size="revisionPage"
      :name="t('backoffice.pipelines.scriptEditor.revisions.caption', { name })"
      :busy="history.isPlaceholderData.value"
    >
      <div data-test="revisions">
        <DataTable
          :columns="columns"
          :rows="rows"
          row-key="revision"
          :caption="
            t('backoffice.pipelines.scriptEditor.revisions.caption', { name })
          "
          :actions-label="
            t('backoffice.pipelines.scriptEditor.revisions.actions')
          "
          actions-class="w-72"
          min-width="min-w-[56rem]"
        >
          <template #cell-revision="{ row }">
            <span :data-revision="row.revision" class="flex flex-col gap-1">
              <span class="font-mono font-bold">r{{ row.revision }}</span>
              <StatusIndicator v-if="row.active" tone="success">
                {{ t('backoffice.pipelines.scriptEditor.revisions.active') }}
              </StatusIndicator>
            </span>
          </template>
          <template #cell-message="{ row }">
            <span class="break-words">{{ row.message }}</span>
          </template>
          <template #cell-author="{ row }">
            {{ row.author }}
            <span class="text-caption text-ink-muted block">
              {{ row.writerKind }}
            </span>
          </template>
          <template #cell-createdAt="{ row }">
            {{ stored(row.createdAt as string) }}
          </template>
          <template #actions="{ row }">
            <div class="flex flex-wrap justify-end gap-2">
              <Button
                size="xs"
                :aria-label="
                  t(
                    'backoffice.pipelines.scriptEditor.revisions.compareLabel',
                    {
                      revision: row.revision,
                    },
                  )
                "
                @click="
                  compare(row.revision as number, row.parentRevision as number)
                "
              >
                {{ t('backoffice.pipelines.scriptEditor.revisions.compare') }}
              </Button>
              <template v-if="canAuthor">
                <Button
                  size="xs"
                  :aria-label="
                    t('backoffice.pipelines.scriptEditor.revisions.loadLabel', {
                      revision: row.revision,
                    })
                  "
                  :disabled="restoring === row.revision"
                  @click="restoring = row.revision as number"
                >
                  {{ t('backoffice.pipelines.scriptEditor.revisions.load') }}
                </Button>
                <Button
                  v-if="!row.active"
                  size="xs"
                  :aria-label="
                    t(
                      'backoffice.pipelines.scriptEditor.revisions.activateLabel',
                      { revision: row.revision },
                    )
                  "
                  @click="emit('activate', row.revision as number)"
                >
                  {{
                    t('backoffice.pipelines.scriptEditor.revisions.activate')
                  }}
                </Button>
              </template>
            </div>
          </template>
        </DataTable>
      </div>
    </PagedList>

    <Panel
      v-if="items.length"
      :title="t('backoffice.pipelines.scriptEditor.revisions.compareHeading')"
      :heading-level="3"
      class="mt-6"
    >
      <div class="flex flex-col gap-4">
        <div class="grid gap-4 md:grid-cols-2">
          <SelectField
            v-model="from"
            :label="t('backoffice.pipelines.scriptEditor.revisions.from')"
            :options="options"
          />
          <SelectField
            v-model="to"
            :label="t('backoffice.pipelines.scriptEditor.revisions.to')"
            :options="options"
          />
        </div>
        <p v-if="!comparing" class="text-body-sm text-ink-muted">
          {{ t('backoffice.pipelines.scriptEditor.revisions.chooseTwo') }}
        </p>
        <QueryState
          v-else
          :loading="older.isPending.value || newer.isPending.value"
          :error="older.error.value ?? newer.error.value"
          @retry="retry"
        >
          <DiffPane
            v-if="older.data.value && newer.data.value"
            :original="older.data.value.content"
            :modified="newer.data.value.content"
            :original-label="
              t('backoffice.pipelines.scriptEditor.source.revision', {
                revision: older.data.value.revision,
              })
            "
            :modified-label="
              t('backoffice.pipelines.scriptEditor.source.revision', {
                revision: newer.data.value.revision,
              })
            "
          />
        </QueryState>
      </div>
    </Panel>
  </QueryState>
</template>
