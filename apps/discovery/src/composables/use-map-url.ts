import { mapUrlState, useUrlState } from 'opendatahub-vue-design/url-state/vue'
import { mapUrlNames } from '@opendatahub/catalog-ui'
import type { MapFlyTarget } from 'opendatahub-vue-design/url-state/vue'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { mapUrl } from '../views/map.url.ts'

/**
 * The map tab's state in the URL: the layers on, the view and the selected record. With an extent
 * (`framed`) the map frames it itself and a URL with no view writes nothing until the person moves the
 * map; without one the map stays at the view it starts at.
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
  return { binding, map, overflow: url.overflow }
}
