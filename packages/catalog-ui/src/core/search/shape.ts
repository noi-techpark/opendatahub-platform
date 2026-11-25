/** The text limit of the API's `shape` parameter (catalog ADR 0033). */
export const maxShapeCharacters = 5000

const kind = /^\s*(MULTI)?POLYGON\s*\(/i
const pair =
  /(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)\s+(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)/gi

/**
 * The `shape` of a link, kept only when it can be a WKT POLYGON or MULTIPOLYGON the API takes. The
 * drawing module of the design system checks and simplifies the shape before it gets here; this
 * keeps a hand-edited link from sending the API a request it refuses.
 */
export function parseShape(value: string | undefined): string | undefined {
  const text = value?.trim()
  if (!text || text.length > maxShapeCharacters || !kind.test(text)) {
    return undefined
  }
  return shapeBounds(text) ? text : undefined
}

/** The west, south, east and north edges of a WKT shape. */
export function shapeBounds(
  wkt: string,
): [number, number, number, number] | undefined {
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
