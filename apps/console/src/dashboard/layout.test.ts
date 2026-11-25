import { describe, expect, it } from 'vitest'
import {
  appendLayout,
  breakpointFor,
  compact,
  deriveLayout,
  flow,
  moveBy,
  place,
  readingOrder,
  reorder,
  resizeBy,
  sanitize,
  scaledWidth,
  setStackedWidth,
} from './layout.ts'
import type { CellMap } from './layout.ts'
import type { PlacedWidget } from './types.ts'

const cells = (
  entries: Record<string, [number, number, number, number]>,
): CellMap =>
  Object.fromEntries(
    Object.entries(entries).map(([id, [x, y, w, h]]) => [id, { x, y, w, h }]),
  )

const noOverlap = (map: CellMap) =>
  Object.entries(map).every(([a, ca]) =>
    Object.entries(map).every(
      ([b, cb]) =>
        a === b ||
        ca.x + ca.w <= cb.x ||
        cb.x + cb.w <= ca.x ||
        ca.y + ca.h <= cb.y ||
        cb.y + cb.h <= ca.y,
    ),
  )

describe('compact', () => {
  it('lets cells fall to the top', () => {
    expect(compact(cells({ a: [0, 3, 4, 2], b: [4, 5, 4, 2] }))).toEqual(
      cells({ a: [0, 0, 4, 2], b: [4, 0, 4, 2] }),
    )
  })

  it('keeps a cell under another one', () => {
    expect(compact(cells({ a: [0, 0, 4, 2], b: [0, 6, 4, 2] })).b!.y).toBe(2)
  })
})

describe('flow', () => {
  it('fills a row and starts the next when the width runs out', () => {
    const out = flow(
      ['a', 'b', 'c'],
      { a: { w: 6, h: 2 }, b: { w: 6, h: 3 }, c: { w: 4, h: 2 } },
      12,
    )
    expect(out).toEqual(
      cells({ a: [0, 0, 6, 2], b: [6, 0, 6, 3], c: [0, 2, 4, 2] }),
    )
  })

  it('never makes a widget wider than the grid', () => {
    expect(flow(['a'], { a: { w: 8, h: 1 } }, 6).a!.w).toBe(6)
  })
})

describe('derived layouts', () => {
  const lg = cells({
    map: [0, 0, 8, 6],
    usage: [8, 0, 4, 3],
    chart: [0, 6, 6, 4],
    links: [6, 6, 4, 3],
  })

  it('halves widths on the six-column grid and keeps the reading order', () => {
    const md = deriveLayout(lg, 'md')
    expect(readingOrder(md)).toEqual(['map', 'usage', 'chart', 'links'])
    expect(md.map!.w).toBe(4)
    expect(md.usage!.w).toBe(2)
    expect(noOverlap(md)).toBe(true)
  })

  it('stacks on two columns: wide widgets take the full width, narrow ones share a row', () => {
    const xs = deriveLayout(lg, 'xs')
    expect(xs.map).toMatchObject({ x: 0, w: 2 })
    expect(xs.usage!.w).toBe(1)
    expect(xs.links!.w).toBe(1)
    expect(xs.links!.y).toBe(xs.chart!.y + xs.chart!.h)
    expect(noOverlap(xs)).toBe(true)
  })

  it('applies what a widget needs where the grid is narrow, on the derived layouts only', () => {
    const hints = {
      usage: { minW: 2, md: { h: 5 }, xs: { w: 2 as const, h: 7 } },
    }
    expect(deriveLayout(lg, 'md', hints).usage).toMatchObject({ w: 2, h: 5 })
    expect(deriveLayout(lg, 'xs', hints).usage).toMatchObject({ w: 2, h: 7 })
    expect(deriveLayout(lg, 'xs', hints).map).toMatchObject({ w: 2, h: 6 })
    expect(noOverlap(deriveLayout(lg, 'xs', hints))).toBe(true)
  })

  it('respects the minimum width of a widget', () => {
    expect(scaledWidth(2, 12, 6, 2)).toBe(2)
    expect(scaledWidth(1, 12, 6)).toBe(1)
    expect(scaledWidth(12, 12, 6)).toBe(6)
  })
})

describe('place, moveBy and resizeBy', () => {
  const base = cells({ a: [0, 0, 4, 3], b: [4, 0, 4, 3], c: [0, 3, 8, 2] })

  it('moves a widget one cell and pushes whatever it lands on down', () => {
    const out = moveBy(base, 'a', 1, 0, 12)
    expect(out.a).toMatchObject({ x: 1, y: 0 })
    expect(out.b!.y).toBeGreaterThanOrEqual(3)
    expect(noOverlap(out)).toBe(true)
  })

  it('keeps a widget inside the grid', () => {
    expect(moveBy(base, 'b', 20, 0, 12).b!.x).toBe(8)
    expect(moveBy(base, 'a', -1, -1, 12).a).toMatchObject({ x: 0, y: 0 })
  })

  it('closes the gap a moved widget leaves', () => {
    const out = moveBy(
      cells({ a: [0, 0, 4, 3], c: [0, 3, 4, 2] }),
      'a',
      0,
      5,
      12,
    )
    expect(out.c).toMatchObject({ x: 0, y: 0 })
    expect(out.a!.y).toBeGreaterThanOrEqual(2)
    expect(noOverlap(out)).toBe(true)
  })

  it('resizes within the limits and the grid', () => {
    const limits = { min: { w: 2, h: 2 }, max: { w: 6, h: 5 } }
    expect(resizeBy(base, 'a', 10, 10, 12, limits).a).toMatchObject({
      w: 6,
      h: 5,
    })
    expect(resizeBy(base, 'a', -10, -10, 12, limits).a).toMatchObject({
      w: 2,
      h: 2,
    })
    expect(noOverlap(resizeBy(base, 'a', 3, 0, 12, limits))).toBe(true)
  })

  it('does not widen a widget past the right edge', () => {
    expect(resizeBy(base, 'b', 10, 0, 12, { min: { w: 1, h: 1 } }).b!.w).toBe(8)
  })

  it('leaves unknown ids alone', () => {
    expect(moveBy(base, 'zzz', 1, 1, 12)).toBe(base)
    expect(place(base, 'a', { x: 0, y: 0, w: 4, h: 3 }, 12)).toEqual(base)
  })
})

describe('stacked editing', () => {
  const xs = cells({ a: [0, 0, 2, 3], b: [0, 3, 1, 2], c: [1, 3, 1, 2] })

  it('reorders by reading position', () => {
    const out = reorder(xs, 'c', 0, 2)
    expect(readingOrder(out)).toEqual(['c', 'a', 'b'])
    expect(noOverlap(out)).toBe(true)
  })

  it('switches a widget between half and full width', () => {
    const wide = setStackedWidth(xs, 'b', 2)
    expect(wide.b).toMatchObject({ w: 2, x: 0 })
    expect(wide.c!.y).toBeGreaterThan(wide.b!.y)
    expect(setStackedWidth(wide, 'b', 1).b!.w).toBe(1)
  })
})

describe('appendLayout', () => {
  const widget = (id: string, h: number): PlacedWidget => ({
    id,
    type: 't',
    options: {},
    layout: {
      lg: { x: 0, y: 0, w: 6, h },
      md: { x: 0, y: 0, w: 3, h },
      xs: { x: 0, y: 0, w: 2, h },
    },
  })

  it('puts the new widget under everything on every breakpoint', () => {
    const layout = appendLayout([widget('a', 4), widget('b', 2)], {
      w: 4,
      h: 3,
    })
    expect(layout.lg).toEqual({ x: 0, y: 4, w: 4, h: 3 })
    expect(layout.md).toEqual({ x: 0, y: 4, w: 2, h: 3 })
    expect(layout.xs).toEqual({ x: 0, y: 4, w: 1, h: 3 })
  })

  it('starts at the top of an empty dashboard', () => {
    expect(appendLayout([], { w: 8, h: 6 }).lg).toEqual({
      x: 0,
      y: 0,
      w: 8,
      h: 6,
    })
  })
})

describe('breakpointFor', () => {
  it.each([
    [1200, 'lg'],
    [900, 'lg'],
    [899, 'md'],
    [560, 'md'],
    [343, 'xs'],
    [0, 'xs'],
  ] as const)('%i is %s', (width, expected) => {
    expect(breakpointFor(width)).toBe(expected)
  })
})

describe('sanitize, with limits and absurd cells', () => {
  it('leaves out a cell that is not believable and never loops over its rows', () => {
    const out = sanitize(
      cells({ a: [0, 1e12, 4, 3], b: [0, 0, 4, 1e7], c: [0, 0, 4, 3] }),
      12,
    )
    expect(Object.keys(out)).toEqual(['c'])
  })

  it("clamps to a widget's limits", () => {
    const out = sanitize(cells({ a: [0, 0, 1, 1] }), 12, {
      a: { min: { w: 3, h: 2 }, max: { w: 6, h: 4 } },
    })
    expect(out.a).toMatchObject({ w: 3, h: 2 })
  })
})

describe('sanitize', () => {
  it('clamps cells into the grid and resolves overlaps of a layout nobody here computed', () => {
    const out = sanitize(
      cells({ a: [0, 0, 20, 2], b: [3, 1, 4, 2], c: [-4, -2, 0, 0] }),
      12,
    )
    expect(out.a).toMatchObject({ x: 0, w: 12 })
    expect(noOverlap(out)).toBe(true)
    expect(Object.values(out).every((cell) => cell.w >= 1 && cell.h >= 1)).toBe(
      true,
    )
    expect(Object.values(out).every((cell) => cell.x >= 0 && cell.y >= 0)).toBe(
      true,
    )
  })

  it('leaves a valid layout as it is', () => {
    const valid = cells({ a: [0, 0, 4, 3], b: [4, 0, 8, 3] })
    expect(sanitize(valid, 12)).toEqual(valid)
  })
})
