import {
  parseSelectionKey,
  selectionKey,
} from 'opendatahub-vue-design/url-state'
import type { MapErrorEvent, MapStateEvent } from 'opendatahub-vue-design/map'
import { mapUrlState, useUrlState } from 'opendatahub-vue-design/url-state/vue'
import { mapUrlNames } from '@opendatahub/catalog-ui'
import { computed, ref, watch } from 'vue'
import type { Ref } from 'vue'
import { mapElementUrl, queryMaxLength, urlPrefixOf } from './map-url.ts'
import type { MapOptions } from './options.ts'
import type { MapHandle } from './use-map-state.ts'

interface Mirrored {
  /** Ids of the layers switched on in the rail. */
  active: Ref<string[]>
  selected: Ref<string | undefined>
  query: Ref<string>
  map: Ref<MapHandle | undefined>
}

type Viewed = Parameters<ReturnType<typeof mapUrlState>['onReady']>[0]

export interface MapUrl {
  /** The options the element is built from: the host's, with the address over them when there is one. */
  options: Ref<MapOptions>
  overflow: Readonly<Ref<boolean>>
  /** `@state` of the map. */
  onState(event: MapStateEvent): void
  /** `@error` of the map: a `sel` it did not find is dropped by replacing the entry. */
  onError(event: MapErrorEvent): void
  /** `@ready` of the map. */
  onReady(map: Viewed): void
  /** Puts the selection in the address in place of the entry that holds it, as a link from before a layer was split is resolved. */
  replaceSelection(key: string | undefined): void
  /** Starts keeping the address and the element's refs in step. */
  mirror(inputs: Mirrored): void
}

const idle = () => undefined

const sameIds = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, i) => id === b[i])

/**
 * The element's state in the page's address, for a host without a router that sets `url-prefix`:
 * the address is read once, at start, into the options the element is built from, and followed
 * afterwards. Without a prefix nothing is read or written: a host with a router listens to the
 * `odh-map-state` events and passes its own address back through the options.
 */
export function useMapUrl(base: Ref<MapOptions>): MapUrl {
  const prefix = urlPrefixOf(base.value.urlPrefix)
  if (!prefix) {
    return {
      options: base,
      overflow: ref(false),
      onState: idle,
      onReady: idle,
      onError: idle,
      replaceSelection: idle,
      mirror: idle,
    }
  }

  const url = useUrlState(mapElementUrl.withPrefix(prefix))
  const binding = mapUrlState(url, { fields: mapUrlNames })
  const { initial } = binding

  // Over the budget the address stops following the element, not the element the address: what
  // the person set stays, though a refused write has already left `url.state`.
  let held: MapOptions | undefined
  const options = computed<MapOptions>(() => {
    if (url.overflow.value && held) return held
    const { state } = url
    held = {
      ...base.value,
      lng: initial.center?.[0] ?? base.value.lng,
      lat: initial.center?.[1] ?? base.value.lat,
      zoom: initial.zoom ?? base.value.zoom,
      layers: state.value.layers ?? base.value.layers,
      selected: state.value.sel ? selectionKey(state.value.sel) : '',
      query: state.value.q,
    }
    return held
  })

  function mirror({ active, selected, query, map }: Mirrored) {
    binding.follow(map)
    watch(active, (ids) =>
      url.set({ layers: sameIds(ids, base.value.layers) ? undefined : ids }),
    )
    watch(selected, (key) => (binding.selected.value = key))
    watch(query, (value) => {
      if (value.length <= queryMaxLength) url.set({ q: value })
    })
  }

  return {
    options,
    overflow: url.overflow,
    onState: binding.onState,
    onReady: binding.onReady,
    onError: binding.onError,
    replaceSelection: (key) =>
      url.set(
        { sel: key ? parseSelectionKey(key) : undefined },
        { history: 'replace' },
      ),
    mirror,
  }
}
