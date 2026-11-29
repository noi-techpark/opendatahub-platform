<script setup lang="ts">
import {
  EmptyState,
  Panel,
  StatusIndicator,
  type DataTableColumn,
  DataTable,
} from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { Distribution } from '../../api/types.ts'
import { enhancementKeys, enhancementTones } from '../../catalog/labels.ts'
import { defaultFilter } from '../../composables/engine-filters.ts'
import { useEnhancements } from '../../composables/use-admin.ts'
import { runsQuery } from '../../views/pipelines/runs.url.ts'
import { shortHash } from '../../format.ts'
import { useRunFormat } from '../pipelines/use-run-format.ts'
import QueryState from '../QueryState.vue'

const props = defineProps<{ distribution: Distribution }>()

const { t } = useMessages()
const { dateTime } = useRunFormat()
const area = 'backoffice.pipelines.panels.enhancements'

const id = computed(() => props.distribution.id)
const enabled = computed(() => Boolean(id.value))
const slices = useEnhancements(id, enabled)
const rows = computed(() =>
  (slices.data.value ?? []).map((slice) => ({
    ...slice,
    id: slice.pipeline,
    enhancedAt: dateTime(slice.enhancedAt),
  })),
)
const columns = computed<DataTableColumn[]>(() => [
  { key: 'pipeline', label: t(`${area}.slice`), mobile: 'title' },
  { key: 'status', label: t(`${area}.result`), mobile: 'field' },
  { key: 'versions', label: t(`${area}.versions`), mobile: 'field' },
  { key: 'enhancedAt', label: t(`${area}.enhanced`), mobile: 'field' },
])
const runsLink = computed(() => ({
  path: '/catalog/pipelines/runs',
  query: runsQuery({
    ...defaultFilter(),
    distributionId: id.value,
    status: [],
    hideDismissed: false,
  }),
}))
</script>

<template>
  <div id="enhancements" class="scroll-mt-4">
    <Panel :title="t(`${area}.title`)">
      <div class="flex flex-col gap-4">
        <p class="text-ink-muted text-body-sm">
          {{ t(`${area}.description`) }}
          <RouterLink :to="runsLink" class="underline">
            {{ t(`${area}.seeRuns`) }}
          </RouterLink>
        </p>
        <QueryState
          :loading="slices.isPending.value"
          :error="slices.error.value"
          @retry="slices.refetch()"
        >
          <EmptyState v-if="!rows.length">{{ t(`${area}.empty`) }}</EmptyState>
          <DataTable
            v-else
            :columns="columns"
            :rows="rows"
            row-key="id"
            :caption="t(`${area}.caption`)"
            min-width="min-w-[40rem]"
            dense
          >
            <template #cell-pipeline="{ row }">
              <span class="font-mono">{{ row.pipeline }}</span>
            </template>
            <template #cell-status="{ row }">
              <StatusIndicator :tone="enhancementTones[row.status]">
                {{ t(enhancementKeys[row.status]) }}
              </StatusIndicator>
              <span v-if="row.error" class="text-danger mt-1 block break-words">
                {{ row.error }}
              </span>
            </template>
            <template #cell-versions="{ row }">
              <span class="text-caption font-mono">
                {{ t(`${area}.pipeline`, { version: row.pipelineVersion }) }}
                <span v-if="row.sourceVersion" class="text-ink-muted block">
                  {{
                    t(`${area}.source`, { hash: shortHash(row.sourceVersion) })
                  }}
                </span>
              </span>
            </template>
          </DataTable>
        </QueryState>
      </div>
    </Panel>
  </div>
</template>
