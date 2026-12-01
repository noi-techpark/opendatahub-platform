import { describe, expect, it } from 'vitest'
import { freeGaps, placeNew } from './placement.ts'

const cell = (x: number, y: number, w: number, h: number) => ({ x, y, w, h })

describe('freeGaps', () => {
  it('finds the free area beside a widget, as wide and tall as it stays free', () => {
    const cells = { a: cell(0, 0, 8, 4), b: cell(8, 0, 4, 2) }
    expect(freeGaps(cells, 12)).toEqual([cell(8, 2, 4, 2)])
  })

  it('offers nothing below the last widget, and nothing too small for a widget', () => {
    expect(freeGaps({ a: cell(0, 0, 12, 3) }, 12)).toEqual([])
    expect(freeGaps({ a: cell(0, 0, 11, 3) }, 12)).toEqual([])
    expect(freeGaps({ a: cell(0, 0, 8, 1), b: cell(0, 1, 12, 2) }, 12)).toEqual(
      [],
    )
  })

  it('stops at the number asked for, top to bottom', () => {
    const cells = {
      a: cell(0, 0, 6, 2),
      b: cell(0, 2, 6, 2),
      c: cell(0, 4, 6, 2),
      d: cell(6, 6, 6, 2),
    }
    expect(freeGaps(cells, 12, { max: 1 })).toEqual([cell(6, 0, 6, 6)])
  })
})

describe('placeNew', () => {
  it('puts a widget below everything without a target', () => {
    const placed = placeNew({ a: cell(0, 0, 6, 3) }, 'n', { w: 4, h: 2 }, 12)
    expect(placed.n).toEqual(cell(0, 3, 4, 2))
    expect(placed.a).toEqual(cell(0, 0, 6, 3))
  })

  it('puts it in a free area at its top left, moving nothing', () => {
    const cells = { a: cell(0, 0, 8, 4), b: cell(8, 0, 4, 2) }
    const placed = placeNew(cells, 'n', { w: 4, h: 2 }, 12, { x: 8, y: 2 })
    expect(placed).toEqual({ ...cells, n: cell(8, 2, 4, 2) })
  })

  it('pushes down what a larger widget would cover, and keeps it inside the grid', () => {
    const cells = {
      a: cell(0, 0, 8, 4),
      b: cell(8, 0, 4, 2),
      c: cell(8, 4, 4, 2),
    }
    const placed = placeNew(cells, 'n', { w: 6, h: 4 }, 12, { x: 8, y: 2 })
    expect(placed.n).toEqual(cell(6, 2, 6, 4))
    expect(placed.c!.y).toBeGreaterThanOrEqual(6)
  })
})
