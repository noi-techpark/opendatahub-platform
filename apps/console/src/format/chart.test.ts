import { describe, expect, it } from 'vitest'
import { indexAt, pathOf, trendPoints, valueAxis } from './chart.ts'

describe('trendPoints', () => {
  it('spans the box from the first to the last value, low values at the bottom', () => {
    const points = trendPoints([1, 3, 2], 100, 32, 2)
    expect(points[0]).toEqual({ x: 2, y: 30 })
    expect(points[1]).toEqual({ x: 50, y: 2 })
    expect(points[2]!.x).toBe(98)
    expect(points[2]!.y).toBeCloseTo(16)
  })

  it('runs a flat series through the middle', () => {
    expect(trendPoints([5, 5, 5], 100, 32, 2).map((p) => p.y)).toEqual([
      16, 16, 16,
    ])
  })
})

describe('pathOf', () => {
  it('moves to the first point and lines to the rest', () => {
    expect(
      pathOf([
        { x: 0, y: 1 },
        { x: 2.25, y: 3 },
      ]),
    ).toBe('M0.0,1.0L2.3,3.0')
  })
})

describe('valueAxis', () => {
  it.each([
    [4.6, 6, [0, 2, 4, 6]],
    [6, 6, [0, 2, 4, 6]],
    [0.9, 1, [0, 0.5, 1]],
    [87, 100, [0, 50, 100]],
  ])('holds %d on an axis up to %d', (max, top, ticks) => {
    const axis = valueAxis(max)
    expect(axis.max).toBe(top)
    expect(axis.ticks).toEqual(ticks)
  })

  it('draws an axis for nothing', () => {
    expect(valueAxis(0).ticks.length).toBeGreaterThan(1)
  })
})

describe('indexAt', () => {
  it('picks the nearest value and stays inside the series', () => {
    expect(indexAt(0, 100, 11)).toBe(0)
    expect(indexAt(52, 100, 11)).toBe(5)
    expect(indexAt(500, 100, 11)).toBe(10)
    expect(indexAt(-20, 100, 11)).toBe(0)
  })
})
