<script setup lang="ts">
import { Map as MapIcon, Pin } from '@lucide/vue'
import { Panel, SmartLink, focusRing } from 'opendatahub-vue-design'
import type { BBox } from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, useId } from 'vue'
import ExtentMap from './ExtentMap.vue'

const props = defineProps<{
  bbox: BBox
  /** The page of the full map, offered when there are tiles to draw. */
  mapHref?: string
  /** The console's pin of the map, offered for a dataset. */
  pinHref?: string
}>()

const { t } = useMessages()
const shown = ref(false)
const coordinatesId = useId()

const coordinates = computed(() => {
  const [west, south, east, north] = props.bbox
  return t('discovery.extent.coordinates', {
    west: west.toFixed(4),
    south: south.toFixed(4),
    east: east.toFixed(4),
    north: north.toFixed(4),
  })
})

const actionClass = [
  'text-body inline-flex items-center gap-2 font-bold hover:text-ink-muted',
  focusRing,
]
</script>

<template>
  <Panel :title="t('discovery.extent.title')">
    <ExtentMap :bbox="bbox" />
    <button
      type="button"
      :aria-expanded="shown"
      :aria-controls="shown ? coordinatesId : undefined"
      :class="[
        'text-body-sm text-ink-muted hover:text-ink mt-3 underline underline-offset-2',
        focusRing,
      ]"
      @click="shown = !shown"
    >
      {{
        shown
          ? t('discovery.extent.hideCoordinates')
          : t('discovery.extent.showCoordinates')
      }}
    </button>
    <p v-if="shown" :id="coordinatesId" class="text-body-sm mt-2 font-mono">
      {{ coordinates }}
    </p>
    <ul
      v-if="mapHref || pinHref"
      class="border-line mt-4 flex flex-col gap-2.5 border-t pt-4"
    >
      <li v-if="mapHref">
        <SmartLink :href="mapHref" :class="actionClass">
          <MapIcon class="size-4" aria-hidden="true" />
          {{ t('discovery.extent.openMap') }}
        </SmartLink>
      </li>
      <li v-if="pinHref">
        <SmartLink :href="pinHref" :class="actionClass">
          <Pin class="size-4" aria-hidden="true" />
          {{ t('discovery.extent.pin') }}
        </SmartLink>
      </li>
    </ul>
  </Panel>
</template>
