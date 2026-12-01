<script setup lang="ts">
import { ArrowDown, ArrowUp, ArrowUpDown } from '@lucide/vue'
import { computed } from 'vue'
import type { SortOrder } from './queues.ts'

const props = defineProps<{
  label: string
  /** The order of this column when the table is sorted by it, else undefined. */
  order?: SortOrder
}>()

defineEmits<{ sort: [] }>()

const ariaSort = computed(() => {
  if (!props.order) return 'none'
  return props.order === 'asc' ? 'ascending' : 'descending'
})
</script>

<template>
  <th
    scope="col"
    :aria-sort="ariaSort"
    class="px-2 py-2.5 align-bottom first:pl-3"
  >
    <button
      type="button"
      class="rounded-control focus-visible:outline-focus inline-flex items-center gap-1 whitespace-nowrap text-left font-bold hover:underline"
      @click="$emit('sort')"
    >
      {{ label }}
      <ArrowUp v-if="order === 'asc'" class="size-3.5" aria-hidden="true" />
      <ArrowDown
        v-else-if="order === 'desc'"
        class="size-3.5"
        aria-hidden="true"
      />
      <ArrowUpDown v-else class="text-ink-muted size-3.5" aria-hidden="true" />
    </button>
  </th>
</template>
