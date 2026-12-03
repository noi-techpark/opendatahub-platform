import { useMediaQuery } from 'opendatahub-vue-design'
import { computed, ref, watch } from 'vue'
import type { Ref } from 'vue'
import { railSide } from '../ui/rail.ts'

/**
 * Where the add panel goes, from the width of the row that holds the dashboard and its panel, and
 * from whether the screen is a phone's. That row's width does not change when the panel opens or
 * closes, so the choice does not flip with it.
 */
export function useRailSide(row: Ref<HTMLElement | null | undefined>) {
  const width = ref(0)
  const roomy = useMediaQuery('(min-width: 640px)')

  watch(
    row,
    (element, _before, onCleanup) => {
      if (!element) return
      width.value = element.clientWidth
      const observer = new ResizeObserver((entries) => {
        width.value = entries[0]?.contentRect.width ?? element.clientWidth
      })
      observer.observe(element)
      onCleanup(() => observer.disconnect())
    },
    { flush: 'post' },
  )

  return computed(() => railSide(width.value, !roomy.value))
}
