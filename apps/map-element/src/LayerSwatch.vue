<script setup lang="ts">
import type { MapLayerMarker } from 'opendatahub-vue-design/map'
import { mapSymbolPaths } from 'opendatahub-vue-design/map'

defineProps<{
  /** Name of the colour token the layer is drawn with. */
  color: string | undefined
  /** The letter the layer's pins hold, when its marker names no symbol. */
  initial: string | undefined
  /** The marker the map draws in the layer's pins: its symbol takes the place of the letter. */
  marker: MapLayerMarker | undefined
}>()
</script>

<template>
  <span
    class="border-ink text-ink flex size-4 shrink-0 items-center justify-center rounded-full border text-[9px] font-bold leading-none"
    :style="{
      background: color ? `rgb(var(--color-${color}))` : undefined,
    }"
    aria-hidden="true"
  >
    <svg
      v-if="marker?.symbol"
      class="size-3 fill-current"
      viewBox="0 0 24 24"
      focusable="false"
    >
      <path :d="mapSymbolPaths[marker.symbol]" fill-rule="evenodd" />
    </svg>
    <template v-else>{{ initial }}</template>
  </span>
</template>
