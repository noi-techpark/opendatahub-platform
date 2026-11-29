import type { MapErrorEvent, MapStateEvent } from 'opendatahub-vue-design/map'
import { selectionKey } from 'opendatahub-vue-design/url-state'
import type { MapFlyTarget } from 'opendatahub-vue-design/url-state/vue'
import { mapUrlState, useUrlState } from 'opendatahub-vue-design/url-state/vue'
import type { Options } from '@opendatahub/widgets/core'
import { mapUrlNames } from '@opendatahub/catalog-ui'
import { computed, ref, watch } from 'vue'
import type { Ref } from 'vue'
import { useRouter } from 'vue-router'
import { mapWidgetUrl, queryMaxLength } from '../views/overview.url.ts'

/** `odh-map-state` of the map element: the map's own state, and what the element adds. */
export interface MapElementState extends MapStateEvent {
  /** Ids switched on in the element's rail; an element of before the address was kept has none. */
  active?: string[]
  /** The text of the rail's search; an element of before the address was kept has none. */
  query?: string
}

/** The map's start view, which the element reports with `odh-widget-ready`. */
export interface MapReady {
  center?: [number, number]
  zoom?: number
}

const sameIds = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, i) => id === b[i])

const listOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(String) : []

/**
 * Keeps one map widget's state in the dashboard's address. The element writes nothing itself: it
 * reports its state, and the address is given back to it through its options (`layers`,
 * `selected`, `query`, and `lng`, `lat` and `zoom` at start) and through `flyTo` when Back or a
 * pasted link changes the view.
 */
export function useMapWidgetUrl(
  id: string,
  options: Ref<Options>,
  element: Ref<MapFlyTarget | null | undefined>,
) {
  const url = useUrlState(mapWidgetUrl(id), { router: useRouter() })
  const binding = mapUrlState(url, { fields: mapUrlNames })
  binding.follow(element)

  const start = ref(binding.initial)
  // A person who edits the widget's own view or first layers is not held to the address; a copy of
  // the same options (Customise, Save, Cancel) is not an edit.
  watch(
    [
      () => options.value.lng,
      () => options.value.lat,
      () => options.value.zoom,
    ],
    () => {
      start.value = {}
      url.set({ map: undefined })
    },
  )
  watch(
    () => listOf(options.value.layers).join('\n'),
    () => url.set({ layers: undefined }),
  )

  // Over the budget the address stops following the map, not the map the address: the element keeps
  // what the person set, which a refused write has already taken out of `url.state`.
  let held: Options | undefined
  const overrides = computed<Options>(() => {
    if (url.overflow.value && held) return held
    const { layers, sel, q } = url.state.value
    const { center, zoom } = start.value
    held = {
      ...(center ? { lng: center[0], lat: center[1] } : {}),
      ...(zoom === undefined ? {} : { zoom }),
      ...(layers ? { layers } : {}),
      selected: sel ? selectionKey(sel) : '',
      query: q,
    }
    return held
  })

  function onState(state: MapElementState) {
    binding.onState(state)
    // Only an element that reports its rail and search is mirrored: layers, place and search are its to say.
    if (!Array.isArray(state.active) || typeof state.query !== 'string') return
    const chosen = state.selected || undefined
    if (chosen !== (url.state.value.sel && selectionKey(url.state.value.sel))) {
      binding.selected.value = chosen
    }
    url.set({
      layers: sameIds(state.active, listOf(options.value.layers))
        ? undefined
        : state.active,
      ...(state.query.length <= queryMaxLength ? { q: state.query } : {}),
    })
  }

  function onReady(ready: MapReady | undefined) {
    const [lng, lat] = ready?.center ?? []
    if (lng === undefined || lat === undefined || ready?.zoom === undefined) {
      return
    }
    const zoom = ready.zoom
    binding.onReady({ getCenter: () => ({ lng, lat }), getZoom: () => zoom })
  }

  return {
    overrides,
    onState,
    onReady,
    onError: (error: MapErrorEvent) => binding.onError(error),
    overflow: url.overflow,
  }
}
