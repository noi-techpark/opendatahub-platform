import { pointsExtent, type BBox } from '@opendatahub/catalog-ui'
import type { MapFeatureInput } from 'opendatahub-vue-design/map'
import { ref, watch, type Ref } from 'vue'

/**
 * The extent of the first positions a live map reads, for a map with no extent of its own to frame.
 * It is set once: the vehicles moving afterwards never move the view.
 */
export function useLiveExtent(
  positions: Ref<Map<string, MapFeatureInput[]>>,
  enabled: () => boolean,
) {
  const extent = ref<BBox>()
  watch(positions, (read) => {
    if (extent.value || !enabled()) return
    extent.value = pointsExtent([...read.values()].flat())
  })
  return extent
}
