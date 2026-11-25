import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Ref } from 'vue'
import { maxLayers } from './options.ts'
import type { MapOptions } from './options.ts'
import { fill } from './text.ts'
import type { MapText } from './text.ts'
import type { useMapData } from './use-map-data.ts'

interface Inputs {
  frame: Ref<HTMLElement | undefined>
  options: Ref<MapOptions>
  text: Ref<MapText>
  data: ReturnType<typeof useMapData>
  /** Problems with the map itself that the rail's foot also says. */
  problems: Ref<string[]>
}

/** The rail beside the map: open or folded, over the map on a narrow frame, and the note at its foot. */
export function useRail({ frame, options, text, data, problems }: Inputs) {
  const width = ref(0)
  const compact = computed(() => width.value > 0 && width.value < 520)
  const open = ref(options.value.rail === 'open')
  const query = ref('')
  const resize = new ResizeObserver(([entry]) => {
    const was = compact.value
    width.value = entry?.contentRect.width ?? 0
    if (compact.value !== was) {
      open.value = compact.value ? false : options.value.rail === 'open'
    }
  })
  onMounted(() => frame.value && resize.observe(frame.value))
  onBeforeUnmount(() => resize.disconnect())
  watch(
    () => options.value.rail,
    (rail) => (open.value = !compact.value && rail === 'open'),
  )

  const note = computed(() => {
    const lines = [...problems.value]
    if (data.refused.value) {
      lines.unshift(fill(text.value.rail.tooMany, { max: maxLayers }))
    }
    if (data.failed.value.length) {
      lines.push(
        fill(text.value.notes.layerFailed, {
          layer: data.failed.value.join(', '),
        }),
      )
    }
    return lines.join(' ')
  })

  return { compact, open, query, note }
}
