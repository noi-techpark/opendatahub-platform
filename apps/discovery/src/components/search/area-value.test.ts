import { describe, expect, it } from 'vitest'
import { valueOfWkt, wktOfValue } from './area-value.ts'

const square = 'POLYGON ((11 46, 12 46, 12 47, 11 47, 11 46))'

function circle(points: number) {
  const ring = Array.from({ length: points }, (_, index) => {
    const angle = (index / points) * 2 * Math.PI
    return [11 + Math.cos(angle), 46 + Math.sin(angle)] as [number, number]
  })
  return { type: 'Polygon' as const, coordinates: [[...ring, ring[0]!]] }
}

describe('valueOfWkt', () => {
  it('gives the map the geometry and the box of a WKT area', () => {
    const value = valueOfWkt(square)
    expect(value?.wkt).toBe(square)
    expect(value?.bbox).toEqual([11, 46, 12, 47])
    expect(value?.geometry.type).toBe('Polygon')
  })

  it('has nothing for no area or for text that is not a polygon', () => {
    expect(valueOfWkt(undefined)).toBeUndefined()
    expect(valueOfWkt('POINT (1 2)')).toBeUndefined()
  })
})

describe('wktOfValue', () => {
  it('sends the text the map made, with the corners it simplified from and to', () => {
    const value = { ...valueOfWkt(square)!, simplified: { from: 401, to: 91 } }
    expect(wktOfValue(value)).toEqual({
      wkt: square,
      simplified: { from: 400, to: 90 },
    })
    expect(wktOfValue(valueOfWkt(square)!)).toEqual({ wkt: square })
  })

  it('simplifies a value built without wkt and says so, counting corners', () => {
    const geometry = circle(400)
    const result = wktOfValue({ geometry, bbox: [10, 45, 12, 47] })!
    expect(result.wkt.length).toBeLessThanOrEqual(5000)
    expect(result.simplified?.from).toBe(400)
    expect(result.simplified!.to).toBeLessThan(250)
  })

  it('has nothing for a value that cannot be brought within the limits', () => {
    const polygon = circle(5).coordinates
    const geometry = {
      type: 'MultiPolygon' as const,
      coordinates: Array.from({ length: 11 }, () => polygon),
    }
    expect(wktOfValue({ geometry, bbox: [10, 45, 12, 47] })).toBeUndefined()
  })
})
