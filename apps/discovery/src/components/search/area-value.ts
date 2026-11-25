import {
  bboxOf,
  parseShape,
  simplifyShape,
  type AreaFilterValue,
} from '@odh/design-system/map'

/** The map's value for a WKT area the search holds, or undefined when it is not one the map can show. */
export function valueOfWkt(
  wkt: string | undefined,
): AreaFilterValue | undefined {
  if (!wkt) return undefined
  const { shape } = parseShape(wkt)
  if (!shape) return undefined
  return { geometry: shape, bbox: bboxOf(shape), wkt }
}

export type AreaWkt =
  { wkt: string; simplified?: AreaFilterValue['simplified'] } | { error: true }

/**
 * The text to send as `shape` for what the map holds. The map brings its value within the API's
 * limits itself; a value built without `wkt` is simplified here.
 */
export function wktOfValue(value: AreaFilterValue): AreaWkt {
  if (value.wkt) {
    return {
      wkt: value.wkt,
      ...(value.simplified ? { simplified: value.simplified } : {}),
    }
  }
  const result = simplifyShape(value.geometry)
  if (!result.wkt) return { error: true }
  return {
    wkt: result.wkt,
    ...(result.simplified
      ? { simplified: { from: result.from, to: result.to } }
      : {}),
  }
}
