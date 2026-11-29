import type { AreaFilterValue } from 'opendatahub-vue-design/map'
import {
  bboxOf,
  parseShape,
  polygonsOf,
  simplifyShape,
  vertexCount,
  type Shape,
} from 'opendatahub-vue-design/shape'

/** The map's value for a WKT area the search holds, or undefined when it is not one the map can show. */
export function valueOfWkt(
  wkt: string | undefined,
): AreaFilterValue | undefined {
  if (!wkt) return undefined
  const { shape } = parseShape(wkt)
  if (!shape) return undefined
  return { geometry: shape, bbox: bboxOf(shape), wkt }
}

export interface AreaWkt {
  wkt: string
  /** Corners before and after, as the map announces them; set when the area was simplified. */
  simplified?: { from: number; to: number }
}

// The map counts the closing position of each ring; a person counts corners.
function corners(shape: Shape, positions: { from: number; to: number }) {
  const rings = polygonsOf(shape).reduce(
    (sum, polygon) => sum + polygon.length,
    0,
  )
  return { from: positions.from - rings, to: positions.to - rings }
}

/**
 * The text to send as `shape` for what the map holds, or undefined when the area cannot be brought
 * within the API's limits. The map does that itself and sets `wkt`; a value built without it is
 * simplified here, so both ways report what they simplified.
 */
export function wktOfValue(value: AreaFilterValue): AreaWkt | undefined {
  if (value.wkt) {
    return {
      wkt: value.wkt,
      ...(value.simplified
        ? { simplified: corners(value.geometry, value.simplified) }
        : {}),
    }
  }
  const result = simplifyShape(value.geometry)
  if (!result.wkt || !result.shape) return undefined
  return {
    wkt: result.wkt,
    ...(result.simplified
      ? {
          simplified: corners(result.shape, {
            from: vertexCount(value.geometry),
            to: result.to,
          }),
        }
      : {}),
  }
}
