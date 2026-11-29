<script setup lang="ts">
import {
  Button,
  DataTable,
  EmptyState,
  Tag,
  type DataTableColumn,
} from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useRoles } from '../../composables/use-roles.ts'
import { useScripts } from '../../composables/use-engine.ts'
import ListPage from '../../components/ListPage.vue'
import { useTimes } from '../../components/pipelines/bindings/times.ts'
import QueryState from '../../components/QueryState.vue'

const { can } = useRoles()
const { t } = useMessages()
const { when } = useTimes()

const scripts = useScripts()
const items = computed(() => scripts.data.value ?? [])
const canAuthor = computed(() => can('pipeline-author'))

const columns = computed<DataTableColumn[]>(() => [
  {
    key: 'name',
    label: t('backoffice.pipelines.scriptList.columns.script'),
    mobile: 'title',
  },
  {
    key: 'language',
    label: t('backoffice.pipelines.scriptList.columns.language'),
  },
  {
    key: 'revision',
    label: t('backoffice.pipelines.scriptList.columns.revision'),
  },
  { key: 'usedBy', label: t('backoffice.pipelines.scriptList.columns.usedBy') },
  { key: 'change', label: t('backoffice.pipelines.scriptList.columns.change') },
])
const rows = computed(() =>
  items.value.map((script) => ({
    ...script,
    change: script.updatedBy,
  })),
)
</script>

<template>
  <ListPage
    :title="t('backoffice.pipelines.titles.scripts')"
    :description="t('backoffice.pipelines.scriptList.description')"
  >
    <template v-if="canAuthor" #actions>
      <Button variant="primary" href="/catalog/pipelines/scripts/new">
        {{ t('backoffice.pipelines.scriptList.new') }}
      </Button>
    </template>
    <QueryState
      :loading="scripts.isPending.value"
      :error="scripts.error.value"
      @retry="scripts.refetch()"
    >
      <EmptyState v-if="!items.length">
        {{ t('backoffice.pipelines.scriptList.none') }}
      </EmptyState>
      <DataTable
        v-else
        :columns="columns"
        :rows="rows"
        row-key="name"
        :caption="t('backoffice.pipelines.titles.scripts')"
      >
        <template #cell-name="{ row }">
          <RouterLink
            :to="`/catalog/pipelines/scripts/${encodeURIComponent(row.name)}/edit`"
            class="font-mono font-bold underline"
          >
            {{ row.name }}
          </RouterLink>
          <span
            v-if="row.description"
            class="text-body-sm text-ink-muted block"
          >
            {{ row.description }}
          </span>
        </template>
        <template #cell-revision="{ row }">
          <template v-if="row.activeRevision !== undefined">
            <span class="font-mono">r{{ row.activeRevision }}</span>
            {{ t('backoffice.pipelines.scriptList.active') }}
          </template>
          <span v-else class="text-ink-muted">
            {{ t('backoffice.pipelines.scriptList.noActive') }}
          </span>
          <Tag
            v-if="row.latestRevision > (row.activeRevision ?? 0)"
            tone="warning"
            class="mt-1"
          >
            {{
              t('backoffice.pipelines.scriptList.storedNotActive', {
                revision: row.latestRevision,
              })
            }}
          </Tag>
        </template>
        <template #cell-usedBy="{ row }">
          <span v-if="!row.usedBy.length" class="text-ink-muted">
            {{ t('backoffice.pipelines.scriptList.noFlow') }}
          </span>
          <ul v-else>
            <li v-for="flow in row.usedBy" :key="flow">
              <RouterLink
                :to="`/catalog/pipelines/flows/${encodeURIComponent(flow)}`"
                class="font-mono underline"
              >
                {{ flow }}
              </RouterLink>
            </li>
          </ul>
        </template>
        <template #cell-change="{ row }">
          {{ row.updatedBy }}
          <span class="text-caption text-ink-muted block">
            {{ when(row.updatedAt) }}
          </span>
        </template>
      </DataTable>
    </QueryState>
  </ListPage>
</template>
