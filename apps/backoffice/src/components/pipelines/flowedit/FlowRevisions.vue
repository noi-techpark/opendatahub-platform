<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  revisionPage,
  useFlowRevision,
  useRevisions,
} from '../../../composables/use-engine.ts'
import { Button, DataTable, EmptyState, Tag } from 'opendatahub-vue-design'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import PagedList from '../../paging/PagedList.vue'
import QueryState from '../../QueryState.vue'
import SelectField from '../../form/SelectField.vue'
import { formatWhen } from './run-text.ts'
import DiffPane from '../script/DiffPane.vue'

const props = defineProps<{ name: string; canAuthor: boolean }>()
const emit = defineEmits<{
  restore: [input: { revision: number; content: string }]
  activate: [revision: number]
}>()

const { t } = useMessages()
const locale = useLocale()
const columns = computed(() => [
  {
    key: 'revision',
    label: t('backoffice.pipelines.flowEditor.revisions.revision'),
  },
  { key: 'message', label: t('backoffice.pipelines.flowEditor.revisions.why') },
  { key: 'author', label: t('backoffice.pipelines.flowEditor.revisions.by') },
  {
    key: 'createdAt',
    label: t('backoffice.pipelines.flowEditor.revisions.stored'),
  },
])

const page = ref(1)
watch(
  () => props.name,
  () => {
    page.value = 1
  },
)
const history = useRevisions('flows', () => props.name, true, page)
const items = computed(() => history.data.value?.items ?? [])

const from = ref('')
const to = ref('')
const fromNumber = computed(() => (from.value ? Number(from.value) : undefined))
const toNumber = computed(() => (to.value ? Number(to.value) : undefined))
const comparing = computed(
  () =>
    fromNumber.value !== undefined &&
    toNumber.value !== undefined &&
    fromNumber.value !== toNumber.value,
)
const older = useFlowRevision(
  () => props.name,
  fromNumber,
  () => comparing.value,
)
const newer = useFlowRevision(
  () => props.name,
  toNumber,
  () => comparing.value,
)
// A revision picked on another page stays in the choices.
const chosenElsewhere = computed(() => {
  const listed = new Set(items.value.map((item) => String(item.revision)))
  return [...new Set([from.value, to.value])].filter(
    (value) => value && !listed.has(value),
  )
})
const options = computed(() => [
  { value: '', label: t('backoffice.pipelines.flowEditor.revisions.choose') },
  ...items.value.map((item) => ({
    value: String(item.revision),
    label: t('backoffice.pipelines.words.pin.revision', {
      revision: item.revision,
      message: item.message,
    }),
  })),
  ...chosenElsewhere.value.map((revision) => ({
    value: revision,
    label: t('backoffice.pipelines.words.revisionNumber', { revision }),
  })),
])

function compare(revision: number, parent: number | undefined) {
  to.value = String(revision)
  from.value = parent ? String(parent) : ''
}

function retry() {
  void older.refetch()
  void newer.refetch()
}

const restoring = ref<number>()
const wanted = useFlowRevision(
  () => props.name,
  restoring,
  () => restoring.value !== undefined,
)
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
      {{ t('backoffice.pipelines.flowEditor.revisions.empty') }}
    </EmptyState>
    <PagedList
      v-else
      v-model:page="page"
      :page-count="history.data.value?.totalPages ?? 1"
      :total="history.data.value?.total"
      :page-size="revisionPage"
      :name="
        t('backoffice.pipelines.flowEditor.revisions.caption', { flow: name })
      "
      :busy="history.isPlaceholderData.value"
    >
      <DataTable
        :columns="columns"
        :rows="items"
        row-key="revision"
        :caption="
          t('backoffice.pipelines.flowEditor.revisions.caption', { flow: name })
        "
        :actions-label="t('backoffice.pipelines.flowEditor.revisions.actions')"
        actions-class="w-72"
        dense
        data-testid="flow-revisions"
      >
        <template #cell-revision="{ row }">
          <span :data-revision="row.revision">
            <span class="font-mono font-bold">r{{ row.revision }}</span>
            <Tag v-if="row.active" tone="success" class="ml-2">
              {{ t('backoffice.pipelines.flowEditor.revisions.active') }}
            </Tag>
          </span>
        </template>
        <template #cell-message="{ row }">
          <span class="break-words">{{ row.message }}</span>
        </template>
        <template #cell-author="{ row }">
          {{ row.author }}
          <span class="text-ink-muted text-caption block">{{
            row.writerKind
          }}</span>
        </template>
        <template #cell-createdAt="{ row }">
          <span class="whitespace-nowrap">{{
            formatWhen(locale.current.value, row.createdAt)
          }}</span>
        </template>
        <template #actions="{ row }">
          <div class="flex flex-wrap justify-end gap-2">
            <Button
              size="xs"
              :aria-label="
                t('backoffice.pipelines.flowEditor.revisions.compareAria', {
                  revision: row.revision,
                })
              "
              @click="compare(row.revision, row.parentRevision)"
            >
              {{ t('backoffice.pipelines.flowEditor.revisions.compare') }}
            </Button>
            <template v-if="canAuthor">
              <Button
                size="xs"
                :aria-label="
                  t('backoffice.pipelines.flowEditor.revisions.loadAria', {
                    revision: row.revision,
                  })
                "
                :disabled="restoring === row.revision"
                @click="restoring = row.revision"
              >
                {{ t('backoffice.pipelines.flowEditor.revisions.load') }}
              </Button>
              <Button
                v-if="!row.active"
                size="xs"
                :aria-label="
                  t('backoffice.pipelines.flowEditor.revisions.activateAria', {
                    revision: row.revision,
                  })
                "
                @click="emit('activate', row.revision)"
              >
                {{ t('backoffice.pipelines.flowEditor.activate.submit') }}
              </Button>
            </template>
          </div>
        </template>
      </DataTable>
    </PagedList>

    <section
      v-if="items.length"
      aria-labelledby="flow-compare-heading"
      class="border-line rounded-control flex flex-col gap-3 border p-4"
    >
      <h3 id="flow-compare-heading" class="text-title-sm">
        {{ t('backoffice.pipelines.flowEditor.revisions.compareTitle') }}
      </h3>
      <div class="grid gap-4 md:grid-cols-2">
        <SelectField
          v-model="from"
          :label="t('backoffice.pipelines.flowEditor.revisions.olderLabel')"
          :options="options"
        />
        <SelectField
          v-model="to"
          :label="t('backoffice.pipelines.flowEditor.revisions.newerLabel')"
          :options="options"
        />
      </div>
      <p v-if="!comparing" class="text-ink-muted text-body-sm">
        {{ t('backoffice.pipelines.flowEditor.revisions.pick') }}
      </p>
      <QueryState
        v-else
        :loading="older.isPending.value || newer.isPending.value"
        :error="older.error.value ?? newer.error.value"
        @retry="retry"
      >
        <template v-if="older.data.value && newer.data.value">
          <DiffPane
            :original="older.data.value.content"
            :modified="newer.data.value.content"
            :original-label="
              t('backoffice.pipelines.words.revisionNumber', {
                revision: older.data.value.revision,
              })
            "
            :modified-label="
              t('backoffice.pipelines.words.revisionNumber', {
                revision: newer.data.value.revision,
              })
            "
          />
        </template>
      </QueryState>
    </section>
  </QueryState>
</template>
