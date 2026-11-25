import { describe, expect, it } from 'vitest'
import { parseShape, shapeBounds } from './shape.ts'

const square = 'POLYGON ((11 46, 12.5 46, 12.5 47, 11 47, 11 46))'

function circle(points: number) {
  const ring = Array.from({ length: points }, (_, index) => {
    const angle = (index / points) * 2 * Math.PI
    return [11 + 0.3 * Math.cos(angle), 46 + 0.3 * Math.sin(angle)]
  })
  return [...ring, ring[0]!]
}

const vertices = (wkt: string) => wkt.split(',').length

describe('parseShape', () => {
  it('keeps a POLYGON and a MULTIPOLYGON within the limits as written', () => {
    const multi =
      'MULTIPOLYGON (((1 2, 3 2, 3 4, 1 2)), ((5 6, 7 6, 7 8, 5 6)))'
    expect(parseShape(square)).toBe(square)
    expect(parseShape(multi)).toBe(multi)
    expect(parseShape(` ${square} `)).toBe(square)
  })

  it('refuses what the API would answer with a 400', () => {
    expect(parseShape(undefined)).toBeUndefined()
    expect(parseShape('')).toBeUndefined()
    expect(parseShape('POINT (1 2)')).toBeUndefined()
    expect(parseShape('POLYGON EMPTY')).toBeUndefined()
    expect(parseShape('POLYGON ((1 2, 3 4))')).toBeUndefined()
    expect(parseShape('POLYGON ((1 2, 3 2, 3 4, 1 5))')).toBeUndefined()
    expect(parseShape('POLYGON ((1 2, 300 2, 3 4, 1 2))')).toBeUndefined()
    expect(parseShape(`SRID=4326;${square}`)).toBeUndefined()
    expect(parseShape('{"type":"Polygon","coordinates":"x"}')).toBeUndefined()
    expect(parseShape('{"type":"Point","coordinates":[1,2]}')).toBeUndefined()
    expect(parseShape('nope')).toBeUndefined()
  })

  it('simplifies WKT over the vertex limit to one the API takes', () => {
    const ring = circle(400)
    const wkt = `POLYGON ((${ring.map((point) => point.join(' ')).join(', ')}))`
    const kept = parseShape(wkt)!
    expect(vertices(kept)).toBeLessThanOrEqual(250)
    expect(kept.length).toBeLessThanOrEqual(5000)
  })

  it('turns the GeoJSON shape of an older link into WKT', () => {
    const polygon = {
      type: 'Polygon',
      coordinates: [
        [
          [11, 46],
          [12.5, 46],
          [12.5, 47],
          [11, 47],
          [11, 46],
        ],
      ],
    }
    expect(parseShape(JSON.stringify(polygon))).toBe(square)
    const multi = { type: 'MultiPolygon', coordinates: [polygon.coordinates] }
    // The design system's module writes a one-polygon MULTIPOLYGON as a POLYGON.
    expect(parseShape(JSON.stringify(multi))).toBe(square)
  })

  it('simplifies a long GeoJSON shape and refuses an unclosed one', () => {
    const long = { type: 'Polygon', coordinates: [circle(400)] }
    expect(vertices(parseShape(JSON.stringify(long))!)).toBeLessThanOrEqual(250)
    const open = { type: 'Polygon', coordinates: [circle(400).slice(0, -1)] }
    expect(parseShape(JSON.stringify(open))).toBeUndefined()
  })
})

describe('shapeBounds', () => {
  it('is the box around every ring and polygon', () => {
    expect(shapeBounds(square)).toEqual([11, 46, 12.5, 47])
    expect(
      shapeBounds(
        'MULTIPOLYGON (((0 0, 1 0, 1 1, 0 0)), ((-5.5 2, 6 2, 6 9, -5.5 2)))',
      ),
    ).toEqual([-5.5, 0, 6, 9])
  })
})
