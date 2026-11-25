<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { startRefDrag } from './ref-drag.ts'
import MapButton, { type MapTarget } from './MapButton.vue'
import type { SchemaRow } from './schema.ts'

const props = defineProps<{
  rows: SchemaRow[]
  mappable: boolean
  targets: MapTarget[]
  label: string
}>()
const emit = defineEmits<{ map: [path: string, input: string] }>()

const { t } = useMessages()

// A field inside a file has no reference of its own: a flow cannot reach into a file.
function canMap(row: SchemaRow) {
  return props.mappable && row.path !== ''
}
</script>

<template>
  <ul class="m-0 flex list-none flex-col p-0" :aria-label="label">
    <li
      v-for="(row, index) in rows"
      :key="`${index}-${row.path}`"
      class="schema-row hover:bg-surface-muted rounded-control text-body-sm flex items-center gap-2 px-1 py-0.5"
      :class="canMap(row) ? 'cursor-grab' : ''"
      :style="{ paddingLeft: `${row.depth * 16 + 4}px` }"
      :draggable="canMap(row)"
      :data-path="row.path"
      @dragstart="canMap(row) && startRefDrag($event, row.path)"
    >
      <span
        class="text-caption truncate font-mono font-semibold"
        :class="row.undeclared ? 'italic' : ''"
        :title="row.description || row.path"
      >
        {{ row.name }}
      </span>
      <span v-if="row.type" class="text-ink-muted text-caption shrink-0">{{
        row.type
      }}</span>
      <span v-if="row.undeclared" class="sr-only"
        >, {{ t('backoffice.pipelines.ndv.schema.undeclared') }}</span
      >
      <span v-if="row.required" class="text-warning text-caption">{{
        t('backoffice.pipelines.ndv.schema.required')
      }}</span>
      <span v-if="canMap(row)" class="ml-auto shrink-0">
        <MapButton
          :path="row.path"
          :targets="targets"
          @map="(path, input) => emit('map', path, input)"
        />
      </span>
    </li>
  </ul>
</template>
