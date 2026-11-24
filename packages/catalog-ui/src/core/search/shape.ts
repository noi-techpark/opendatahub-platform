import type { Area } from '../types.ts'

export const maxShapeVertices = 100

type Ring = number[][]

export class ShapeTooComplexError extends Error {
  constructor() {
    super('The area has too many polygon rings to fit in a link.')
    this.name = 'ShapeTooComplexError'
  }
}

function ringsOf(shape: Area): Ring[][] {
  return shape.type === 'Polygon' ? [shape.coordinates] : shape.coordinates
}

function rounded(ring: Ring): Ring {
  return ring
    .slice(0, -1)
    .map((point) => point.slice(0, 2).map((value) => Number(value.toFixed(6))))
}

// The corner whose triangle with its neighbours is smallest changes the area least when dropped.
function leastSignificantCorner(rings: Ring[]): [number, number] {
  let smallest = Infinity
  let selected: [number, number] = [0, 0]
  rings.forEach((ring, ringIndex) => {
    if (ring.length <= 3) return
    ring.forEach((point, index) => {
      const before = ring[(index + ring.length - 1) % ring.length]!
      const after = ring[(index + 1) % ring.length]!
      const area = Math.abs(
        (before[0]! - after[0]!) * (point[1]! - before[1]!) -
          (before[0]! - point[0]!) * (after[1]! - before[1]!),
      )
      if (area < smallest) {
        smallest = area
        selected = [ringIndex, index]
      }
    })
  })
  return selected
}

/**
 * A shape travels in the URL so a search can be shared; a freehand drawing is simplified to
 * `maxShapeVertices` while every ring keeps its closure.
 */
export function compactShape(shape: Area): Area {
  const polygons = ringsOf(shape)
  const rings = polygons.flatMap((polygon) => polygon.map(rounded))
  if (rings.length * 4 > maxShapeVertices) throw new ShapeTooComplexError()
  let vertices = rings.reduce((total, ring) => total + ring.length + 1, 0)
  while (vertices > maxShapeVertices) {
    const [ringIndex, pointIndex] = leastSignificantCorner(rings)
    rings[ringIndex]!.splice(pointIndex, 1)
    vertices--
  }
  let index = 0
  const coordinates = polygons.map((polygon) =>
    polygon.map(() => {
      const ring = rings[index++]!
      return [...ring, [...ring[0]!]]
    }),
  )
  if (shape.type === 'Polygon') {
    return { type: 'Polygon', coordinates: coordinates[0]! }
  }
  return { type: 'MultiPolygon', coordinates }
}

function isPosition(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    value.every((item) => typeof item === 'number' && Number.isFinite(item))
  )
}

function isRing(value: unknown): boolean {
  return Array.isArray(value) && value.length >= 4 && value.every(isPosition)
}

function isPolygon(value: unknown): boolean {
  return Array.isArray(value) && value.length > 0 && value.every(isRing)
}

export function parseShape(value: string | undefined): Area | undefined {
  if (!value) return undefined
  try {
    const shape = JSON.parse(value) as { type?: unknown; coordinates?: unknown }
    if (shape.type === 'Polygon' && isPolygon(shape.coordinates)) {
      return shape as Area
    }
    if (
      shape.type === 'MultiPolygon' &&
      Array.isArray(shape.coordinates) &&
      shape.coordinates.length > 0 &&
      shape.coordinates.every(isPolygon)
    ) {
      return shape as Area
    }
  } catch {
    return undefined
  }
  return undefined
}

/** The west, south, east and north edges of a shape. */
export function shapeBounds(
  shape: Area,
): [number, number, number, number] | undefined {
  const polygons =
    shape.type === 'Polygon' ? [shape.coordinates] : shape.coordinates
  const points = polygons.flat(2)
  if (!points.length) return undefined
  const lons = points.map((point) => point[0]!)
  const lats = points.map((point) => point[1]!)
  return [
    Math.min(...lons),
    Math.min(...lats),
    Math.max(...lons),
    Math.max(...lats),
  ]
}

export function rectangle(
  west: number,
  south: number,
  east: number,
  north: number,
): Area {
  return {
    type: 'Polygon',
    coordinates: [
      [
        [west, south],
        [east, south],
        [east, north],
        [west, north],
        [west, south],
      ],
    ],
  }
}
