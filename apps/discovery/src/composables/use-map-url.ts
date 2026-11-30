import { mapUrlState, useUrlState } from 'opendatahub-vue-design/url-state/vue'
import { parseSelectionKey } from 'opendatahub-vue-design/url-state'
import type { MapErrorEvent } from 'opendatahub-vue-design/map'
import { mapUrlNames } from '@opendatahub/catalog-ui'
import {
  useLegacyLayers,
  useLegacySelection,
} from '@opendatahub/catalog-ui/vue'
import type { MapFlyTarget } from 'opendatahub-vue-design/url-state/vue'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { mapUrl } from '../views/map.url.ts'

/**
 * The map tab's state in the URL: the layers on, the view and the selected record. With an extent
 * (`framed`) the map frames it itself and a URL with no view writes nothing until the person moves the
 * map; without one the map stays at the view it starts at. A link from before a distribution was split
 * into routes and stops names its parts: its layers and its selection are read as theirs.
 */
export function useMapUrl(allLayers: () => readonly string[], framed: boolean) {
  const url = useUrlState(mapUrl, { router: useRouter() })
  const binding = mapUrlState(url, {
    fields: mapUrlNames,
    allLayers,
    fit: framed,
  })
  const map = ref<MapFlyTarget | null>(null)
  binding.follow(map)

  useLegacyLayers({
    known: allLayers,
    named: () => url.state.value.layers,
    write: (ids) => (binding.visible.value = ids),
  })
  const legacy = useLegacySelection({
    known: allLayers,
    selected: () => binding.selected.value,
    select: (key) =>
      url.set(
        { sel: key ? parseSelectionKey(key) : undefined },
        { history: 'replace' },
      ),
  })
  const onError = (event: MapErrorEvent) => {
    binding.onError(event)
    legacy.onError(event)
  }

  return { binding: { ...binding, onError }, map, overflow: url.overflow }
}
