import {
  parseShape as readShape,
  simplifyShape,
  toWkt,
  validateShape,
  type Shape,
} from '@odh/design-system/shape'

const decimals = 8

function isPosition(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    value.every((item) => typeof item === 'number' && Number.isFinite(item))
  )
}

function isRings(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((ring) => Array.isArray(ring) && ring.every(isPosition))
  )
}

// Links made before the search took WKT carry the shape as GeoJSON.
function geoJsonToWkt(text: string): string | undefined {
  try {
    const shape = JSON.parse(text) as { type?: unknown; coordinates?: unknown }
    const coordinates = shape.coordinates
    if (shape.type === 'Polygon' && isRings(coordinates)) {
      return toWkt(shape as Shape, decimals)
    }
    if (
      shape.type === 'MultiPolygon' &&
      Array.isArray(coordinates) &&
      coordinates.length > 0 &&
      coordinates.every(isRings)
    ) {
      return toWkt(shape as Shape, decimals)
    }
  } catch {
    return undefined
  }
  return undefined
}

/**
 * The `shape` of a link as the WKT the API takes, or undefined when it is none. WKT within the
 * API's limits (`validateShape`) is kept as written; a longer one, or a GeoJSON polygon from an
 * older link, is simplified by the design system's shape module. A link edited by hand never makes
 * the API answer 400.
 */
export function parseShape(value: string | undefined): string | undefined {
  const text = value?.trim()
  if (!text) return undefined
  const wkt = text.startsWith('{') ? geoJsonToWkt(text) : text
  if (!wkt) return undefined
  const { shape } = readShape(wkt)
  if (!shape) return undefined
  if (wkt === text && validateShape(shape) === undefined) return text
  return simplifyShape(shape).wkt
}

/** The west, south, east and north edges of a WKT shape. */
export function shapeBounds(
  wkt: string,
): [number, number, number, number] | undefined {
  const pair =
    /(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)\s+(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)/gi
  const lons: number[] = []
  const lats: number[] = []
  for (const match of wkt.matchAll(pair)) {
    lons.push(Number(match[1]))
    lats.push(Number(match[2]))
  }
  if (!lons.length) return undefined
  return [
    Math.min(...lons),
    Math.min(...lats),
    Math.max(...lons),
    Math.max(...lats),
  ]
}
