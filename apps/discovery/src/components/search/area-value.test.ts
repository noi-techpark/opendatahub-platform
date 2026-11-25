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
  it('sends the text the map made, with what it simplified', () => {
    const simplified = { from: 400, to: 90 }
    expect(wktOfValue({ ...valueOfWkt(square)!, simplified })).toEqual({
      wkt: square,
      simplified,
    })
    expect(wktOfValue(valueOfWkt(square)!)).toEqual({ wkt: square })
  })

  it('simplifies a value built without wkt to the API limits', () => {
    const geometry = circle(400)
    const result = wktOfValue({ geometry, bbox: [10, 45, 12, 47] })
    expect('wkt' in result && result.wkt.length).toBeLessThanOrEqual(5000)
    expect('simplified' in result && result.simplified?.from).toBe(401)
  })
})
