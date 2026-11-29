import type { MapStateEvent } from 'opendatahub-vue-design/map'
import { watch } from 'vue'
import type { Ref } from 'vue'

/**
 * What `odh-map-state` carries: the design system's state of the map, with `selected` as the element
 * holds it (a place of a tile layer is selected before it is drawn), and what only the element knows:
 * `active`, the ids switched on in the rail (`layers` is what the map draws), and `query`, the rail's search.
 */
export interface ElementStateEvent extends MapStateEvent {
  active: string[]
  query: string
}

interface Inputs {
  active: Ref<string[]>
  selected: Ref<string | undefined>
  query: Ref<string>
  emit: (name: string, detail?: unknown) => boolean
}

/** Tells the host the element's state each time the map reports its own and when the rail's search changes. */
export function useStateReport({ active, selected, query, emit }: Inputs) {
  let last: MapStateEvent | undefined

  function send() {
    if (!last) return
    const detail: ElementStateEvent = {
      ...last,
      selected: selected.value,
      active: [...active.value],
      query: query.value,
    }
    emit('odh-map-state', detail)
  }

  watch(query, send)

  return {
    onState(event: MapStateEvent) {
      last = event
      send()
    },
  }
}
