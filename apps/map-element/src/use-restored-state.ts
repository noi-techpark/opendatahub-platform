import { watch } from 'vue'
import type { Ref } from 'vue'
import type { MapOptions } from './options.ts'

interface Inputs {
  options: Ref<MapOptions>
  selected: Ref<string | undefined>
  query: Ref<string>
}

/**
 * Takes the selected place and the rail's search from the options, which a host fills from its own
 * address. A value the element already
 * holds is left alone, so the person's typing keeps its spaces.
 */
export function useRestoredState({ options, selected, query }: Inputs) {
  watch(
    () => options.value.selected,
    (key) => {
      if ((key || undefined) !== selected.value)
        selected.value = key || undefined
    },
    { immediate: true },
  )
  watch(
    () => options.value.query,
    (value) => {
      if (value !== query.value.trim()) query.value = value
    },
    { immediate: true },
  )
}
