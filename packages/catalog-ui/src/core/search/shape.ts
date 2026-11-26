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
