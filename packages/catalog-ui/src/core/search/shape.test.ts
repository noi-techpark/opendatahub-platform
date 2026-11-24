import { describe, expect, it } from 'vitest'
import {
  compactShape,
  maxShapeVertices,
  parseShape,
  rectangle,
  ShapeTooComplexError,
  shapeBounds,
} from './shape.ts'
import type { Area } from '../types.ts'

function circle(points: number): Area {
  const ring = Array.from({ length: points }, (_, index) => {
    const angle = (index / points) * 2 * Math.PI
    return [11 + Math.cos(angle), 46 + Math.sin(angle)]
  })
  return { type: 'Polygon', coordinates: [[...ring, ring[0]!]] }
}

describe('compactShape', () => {
  it('leaves a rectangle as it is and rounds to six decimals', () => {
    const shape = rectangle(11.123456789, 46, 12, 47)
    expect(compactShape(shape)).toEqual(rectangle(11.123457, 46, 12, 47))
  })

  it('simplifies a freehand drawing to the vertex limit and keeps the ring closed', () => {
    const shape = compactShape(circle(400))
    const ring = (shape as { coordinates: number[][][] }).coordinates[0]!
    expect(ring.length).toBeLessThanOrEqual(maxShapeVertices)
    expect(ring[0]).toEqual(ring[ring.length - 1])
  })

  it('refuses a drawing with too many rings', () => {
    const polygon = rectangle(1, 2, 3, 4).coordinates
    const shape: Area = {
      type: 'MultiPolygon',
      coordinates: Array.from({ length: 30 }, () => polygon),
    } as Area
    expect(() => compactShape(shape)).toThrow(ShapeTooComplexError)
  })
})

describe('parseShape', () => {
  it('reads a polygon and a multipolygon', () => {
    const polygon = rectangle(1, 2, 3, 4)
    expect(parseShape(JSON.stringify(polygon))).toEqual(polygon)
    const multi = { type: 'MultiPolygon', coordinates: [polygon.coordinates] }
    expect(parseShape(JSON.stringify(multi))).toEqual(multi)
  })

  it('refuses anything else', () => {
    expect(parseShape(undefined)).toBeUndefined()
    expect(parseShape('[1,2]')).toBeUndefined()
    expect(parseShape('{"type":"Polygon","coordinates":"x"}')).toBeUndefined()
  })
})

describe('shapeBounds', () => {
  it('is the box around every ring', () => {
    expect(shapeBounds(rectangle(11, 46, 12.5, 47))).toEqual([11, 46, 12.5, 47])
  })
})
