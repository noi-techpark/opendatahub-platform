import { describe, expect, it } from 'vitest'
import { shapeBounds } from './shape.ts'

const square = 'POLYGON ((11 46, 12.5 46, 12.5 47, 11 47, 11 46))'

describe('shapeBounds', () => {
  it('is the box around every ring and polygon', () => {
    expect(shapeBounds(square)).toEqual([11, 46, 12.5, 47])
    expect(
      shapeBounds(
        'MULTIPOLYGON (((0 0, 1 0, 1 1, 0 0)), ((-5.5 2, 6 2, 6 9, -5.5 2)))',
      ),
    ).toEqual([-5.5, 0, 6, 9])
  })

  it('is nothing for text without a position', () => {
    expect(shapeBounds('POLYGON EMPTY')).toBeUndefined()
  })
})
