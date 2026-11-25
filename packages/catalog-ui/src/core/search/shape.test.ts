import { describe, expect, it } from 'vitest'
import { maxShapeCharacters, parseShape, shapeBounds } from './shape.ts'

const square = 'POLYGON ((11 46, 12.5 46, 12.5 47, 11 47, 11 46))'

describe('parseShape', () => {
  it('keeps a POLYGON and a MULTIPOLYGON as they are', () => {
    const multi = `MULTIPOLYGON (((${square.slice(10, -2)})), ((1 2, 3 2, 3 4, 1 2)))`
    expect(parseShape(square)).toBe(square)
    expect(parseShape(multi)).toBe(multi)
    expect(parseShape('polygon((1 2, 3 2, 3 4, 1 2))')).toBe(
      'polygon((1 2, 3 2, 3 4, 1 2))',
    )
  })

  it('refuses anything the API would answer with a 400', () => {
    expect(parseShape(undefined)).toBeUndefined()
    expect(parseShape('')).toBeUndefined()
    expect(parseShape('POINT (1 2)')).toBeUndefined()
    expect(parseShape('POLYGON EMPTY')).toBeUndefined()
    expect(parseShape('{"type":"Polygon","coordinates":[]}')).toBeUndefined()
    expect(parseShape(`POLYGON ((${'1 2, '.repeat(2000)}1 2))`)).toBeUndefined()
    expect(`POLYGON ((${'1 2, '.repeat(2000)}1 2))`.length).toBeGreaterThan(
      maxShapeCharacters,
    )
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
