<script setup lang="ts">
import { TriangleAlert } from '@lucide/vue'
import type { StoreWidgets } from '@opendatahub/config'
import { useStoreConsequence } from '../../composables/use-store-consequence.ts'

const props = defineProps<{
  /** Who made the widget, as the store names them; empty when it does not. */
  publisher: string
  settings: StoreWidgets | undefined
}>()

const { lead, reach } = useStoreConsequence(
  () => props.publisher,
  () => props.settings,
)
</script>

<template>
  <div
    :class="[
      'rounded-control flex items-start gap-3 p-3',
      publisher ? 'bg-warning/10' : 'bg-danger/10 border-danger border',
    ]"
    data-testid="store-consequence"
    :data-named="publisher ? 'true' : 'false'"
  >
    <TriangleAlert
      :class="['mt-0.5 size-5 shrink-0', publisher ? '' : 'text-danger']"
      aria-hidden="true"
    />
    <p class="text-body">
      <span :class="publisher ? '' : 'font-bold'">{{ lead }}</span>
      {{ reach }}
    </p>
  </div>
</template>
