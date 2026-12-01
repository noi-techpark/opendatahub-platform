import { place } from './layout.ts'
import type { CellMap } from './layout.ts'
import type { Cell, Size } from './types.ts'

/** The id a new widget has in a layout while its place is worked out. */
const NEW = '\u0000new'

/** The smallest free area worth an "Add here": a widget of two columns and two rows fits it. */
export const MIN_GAP: Size = { w: 2, h: 2 }

function occupancy(cells: CellMap, cols: number, rows: number): boolean[][] {
  const taken = Array.from({ length: rows }, () =>
    Array<boolean>(cols).fill(false),
  )
  for (const cell of Object.values(cells)) {
    for (let y = cell.y; y < Math.min(rows, cell.y + cell.h); y++) {
      for (let x = cell.x; x < Math.min(cols, cell.x + cell.w); x++) {
        taken[y]![x] = true
      }
    }
  }
  return taken
}

function widestFrom(taken: boolean[][], x: number, y: number): number {
  let w = 0
  while (x + w < taken[y]!.length && !taken[y]![x + w]) w++
  return w
}

function tallestFrom(taken: boolean[][], x: number, y: number, w: number) {
  let h = 0
  while (
    y + h < taken.length &&
    taken[y + h]!.slice(x, x + w).every((cell) => !cell)
  ) {
    h++
  }
  return h
}

/**
 * Free areas inside the part of the grid that widgets already use, top to bottom: each is the
 * widest run of free cells at its top left corner, as tall as that run stays free. Areas below
 * the last widget are not gaps; the end of the grid has its own "Add widget".
 */
export function freeGaps(
  cells: CellMap,
  cols: number,
  { min = MIN_GAP, max = 4 }: { min?: Size; max?: number } = {},
): Cell[] {
  const rows = Math.max(0, ...Object.values(cells).map((c) => c.y + c.h))
  const taken = occupancy(cells, cols, rows)
  const gaps: Cell[] = []
  for (let y = 0; y < rows && gaps.length < max; y++) {
    for (let x = 0; x < cols && gaps.length < max; x++) {
      if (taken[y]![x]) continue
      const w = widestFrom(taken, x, y)
      const h = tallestFrom(taken, x, y, w)
      if (w >= min.w && h >= min.h) {
        gaps.push({ x, y, w, h })
        for (let row = y; row < y + h; row++) {
          for (let col = x; col < x + w; col++) taken[row]![col] = true
        }
      }
      x += w - 1
    }
  }
  return gaps
}

/**
 * Where a new widget of `size` goes: at the top left of `target` when one is given, pushing down
 * whatever it would cover, and otherwise below everything. Returns the whole layout with it.
 */
export function placeNew(
  cells: CellMap,
  id: string,
  size: Size,
  cols: number,
  target?: Pick<Cell, 'x' | 'y'>,
): CellMap {
  const w = Math.min(size.w, cols)
  if (!target) {
    const bottom = Math.max(0, ...Object.values(cells).map((c) => c.y + c.h))
    return { ...cells, [id]: { x: 0, y: bottom, w, h: size.h } }
  }
  const x = Math.max(0, Math.min(target.x, cols - w))
  const placed = place(
    { ...cells, [NEW]: { x, y: target.y, w, h: size.h } },
    NEW,
    { x, y: target.y, w, h: size.h },
    cols,
  )
  const { [NEW]: cell, ...rest } = placed
  return { ...rest, [id]: cell! }
}
