export type BBox = [number, number, number, number]

/** A west, south, east, north box inside the world, the way the API states an extent. */
export function validBbox(bbox: number[] | undefined): bbox is BBox {
  if (bbox?.length !== 4 || !bbox.every(Number.isFinite)) return false
  const [west, south, east, north] = bbox as BBox
  return (
    west >= -180 &&
    east <= 180 &&
    south >= -90 &&
    north <= 90 &&
    west <= east &&
    south <= north
  )
}
