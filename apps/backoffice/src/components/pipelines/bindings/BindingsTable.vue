<script setup lang="ts">
import {
  Button,
  Checkbox,
  DataTable,
  StatusIndicator,
  Tag,
  type DataTableColumn,
} from 'opendatahub-vue-design'
import type { MessageKey } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { Binding, Flow } from '../../../composables/engine-types.ts'
import { runLink } from '../engine.ts'
import RunStatus from '../RunStatus.vue'
import { bindingTags, scheduleText } from './binding-text.ts'
import { appliesTo, bindingName } from './bindings-list.ts'
import { useTimes } from './times.ts'

const props = defineProps<{
  bindings: Binding[]
  flows: Flow[]
  caption: string
  canAuthor: boolean
}>()
const selected = defineModel<string[]>('selected', { default: () => [] })
const emit = defineEmits<{ remove: [binding: Binding] }>()

const { t } = useMessages()
const { when, relative } = useTimes()

const allOnPage = computed(
  () =>
    props.bindings.length > 0 &&
    props.bindings.every((binding) => selected.value.includes(binding.id)),
)

const key = (name: string) =>
  `backoffice.pipelines.bindings.table.${name}` as MessageKey
const columns = computed<DataTableColumn[]>(() => [
  { key: 'select', label: t(key('select')), mobile: 'hidden' },
  { key: 'flow', label: t(key('flow')), mobile: 'title' },
  { key: 'applies', label: t(key('applies')) },
  { key: 'schedule', label: t(key('schedule')) },
  { key: 'next', label: t(key('next')) },
  { key: 'last', label: t(key('last')) },
  { key: 'paused', label: t(key('paused')) },
  { key: 'state', label: t(key('state')) },
])
const rows = computed(() =>
  props.bindings.map((binding) => ({
    ...binding,
    select: binding.id,
    applies: appliesTo(t, binding, props.flows),
    scheduleText: scheduleText(t, binding.schedule),
    name: bindingName(t, binding, props.flows),
    tags: bindingTags(t, binding),
  })),
)

function toggleAll(checked: boolean) {
  const rest = selected.value.filter(
    (id) => !props.bindings.some((binding) => binding.id === id),
  )
  selected.value = checked
    ? [...rest, ...props.bindings.map((binding) => binding.id)]
    : rest
}

function toggle(id: string, checked: boolean) {
  selected.value = checked
    ? [...selected.value, id]
    : selected.value.filter((item) => item !== id)
}

function remove(id: string) {
  const binding = props.bindings.find((item) => item.id === id)
  if (binding) emit('remove', binding)
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <Checkbox
      :model-value="allOnPage"
      :emphasize-checked="false"
      @update:model-value="toggleAll"
    >
      {{ t(key('selectAll')) }}
    </Checkbox>
    <DataTable
      :columns="columns"
      :rows="rows"
      row-key="id"
      :caption="caption"
      :actions-label="t('backoffice.pipelines.bindings.actions')"
      actions-class="w-44"
      min-width="min-w-[72rem]"
      dense
    >
      <template #cell-select="{ row }">
        <Checkbox
          :model-value="selected.includes(row.id)"
          :emphasize-checked="false"
          @update:model-value="(checked) => toggle(row.id, checked)"
        >
          <span class="sr-only">
            {{ t(key('selectOne'), { name: row.name }) }}
          </span>
        </Checkbox>
      </template>
      <template #cell-flow="{ row }">
        <RouterLink
          :to="`/catalog/pipelines/flows/${encodeURIComponent(row.flow)}`"
          class="font-semibold underline"
        >
          {{ row.flow }}
        </RouterLink>
      </template>
      <template #cell-applies="{ row }">
        <RouterLink
          v-if="row.scope === 'distribution' && !row.orphan"
          :to="`/catalog/distributions/${encodeURIComponent(row.distributionId ?? '')}`"
          class="underline"
        >
          {{ row.applies }}
        </RouterLink>
        <RouterLink
          v-else-if="row.scope === 'dataset' && !row.orphan"
          :to="`/catalog/datasets/${encodeURIComponent(row.datasetId ?? '')}`"
          class="underline"
        >
          {{ row.applies }}
        </RouterLink>
        <span v-else>{{ row.applies }}</span>
      </template>
      <template #cell-schedule="{ row }">
        {{ row.scheduleText }}
      </template>
      <template #cell-next="{ row }">
        <template v-if="row.nextRunAt">
          <span :title="when(row.nextRunAt)">{{
            relative(row.nextRunAt)
          }}</span>
          <span v-if="row.paused" class="text-caption text-warning block">
            {{ t(key('held')) }}
          </span>
        </template>
        <span v-else class="text-ink-muted">
          {{ t('backoffice.pipelines.words.none') }}
        </span>
      </template>
      <template #cell-last="{ row }">
        <template v-if="row.lastRun">
          <RunStatus :status="row.lastRun.status" />
          <span
            v-if="row.lastRun.finishedAt"
            class="text-caption text-ink-muted block"
            :title="when(row.lastRun.finishedAt)"
          >
            {{ relative(row.lastRun.finishedAt) }}
          </span>
          <RouterLink
            :to="runLink(row.lastRun.id)"
            class="underline"
            :aria-label="t(key('lastDetails'), { name: row.name })"
          >
            {{ t('backoffice.pipelines.words.details') }}
          </RouterLink>
        </template>
        <span v-else class="text-ink-muted">
          {{ t('backoffice.pipelines.words.noRunYet') }}
        </span>
      </template>
      <template #cell-paused="{ row }">
        <template v-if="row.paused">
          <StatusIndicator tone="warning">
            {{ t(key('pausedYes')) }}
          </StatusIndicator>
          <span class="text-caption block">
            {{
              row.paused.reason
                ? t(key('pausedByReason'), {
                    by: row.paused.pausedBy,
                    reason: row.paused.reason,
                  })
                : t(key('pausedBy'), { by: row.paused.pausedBy })
            }}
          </span>
          <span class="text-caption text-ink-muted block">
            {{ t(key('pausedSince'), { at: when(row.paused.pausedAt) }) }}
          </span>
        </template>
        <span v-else class="text-ink-muted">{{ t(key('pausedNo')) }}</span>
      </template>
      <template #cell-state="{ row }">
        <span class="flex flex-wrap gap-1">
          <StatusIndicator
            v-if="row.enabled && !row.tags.length"
            tone="success"
          >
            {{ t(key('enabled')) }}
          </StatusIndicator>
          <Tag v-for="tag in row.tags" :key="tag.label" :tone="tag.tone">
            {{ tag.label }}
          </Tag>
        </span>
      </template>
      <template #actions="{ row }">
        <span class="flex flex-wrap gap-2">
          <Button
            size="xs"
            :href="`/catalog/pipelines/bindings/${encodeURIComponent(row.id)}`"
            :aria-label="
              t(canAuthor ? key('editOne') : key('openOne'), { name: row.name })
            "
          >
            {{ t(canAuthor ? key('edit') : key('open')) }}
          </Button>
          <Button
            v-if="canAuthor"
            size="xs"
            variant="danger"
            :aria-label="t(key('deleteOne'), { name: row.name })"
            @click="remove(row.id)"
          >
            {{ t(key('delete')) }}
          </Button>
        </span>
      </template>
    </DataTable>
  </div>
</template>
