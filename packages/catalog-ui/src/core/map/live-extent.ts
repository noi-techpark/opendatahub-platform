import type { MapFeatureInput } from 'opendatahub-vue-design/map'
import type { BBox } from '../geo.ts'

/** The box that holds the points of the features, or nothing when there are none. */
export function pointsExtent(
  features: readonly MapFeatureInput[],
): BBox | undefined {
  let box: BBox | undefined
  for (const { geometry } of features) {
    if (geometry.type !== 'Point') continue
    const [lng, lat] = geometry.coordinates
    if (lng === undefined || lat === undefined) continue
    box = box
      ? [
          Math.min(box[0], lng),
          Math.min(box[1], lat),
          Math.max(box[2], lng),
          Math.max(box[3], lat),
        ]
      : [lng, lat, lng, lat]
  }
  return box
}
