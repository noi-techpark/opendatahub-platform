import { breakpointOrder, breakpoints } from './types.ts'
import type {
  Breakpoint,
  Cell,
  PlacedWidget,
  Size,
  WidgetLayout,
} from './types.ts'

export type CellMap = Record<string, Cell>

const overlaps = (a: Cell, b: Cell) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** Widgets in reading order: top to bottom, then left to right. */
export function readingOrder(cells: CellMap): string[] {
  return Object.keys(cells).sort(
    (a, b) =>
      cells[a]!.y - cells[b]!.y ||
      cells[a]!.x - cells[b]!.x ||
      a.localeCompare(b),
  )
}

function fall(cell: Cell, placed: Cell[]): Cell {
  const out = { ...cell }
  while (
    out.y > 0 &&
    !placed.some((other) => overlaps(other, { ...out, y: out.y - 1 }))
  ) {
    out.y -= 1
  }
  return out
}

/** Lets every cell fall to the highest row it can occupy, in reading order. */
export function compact(cells: CellMap): CellMap {
  const out: CellMap = {}
  for (const id of readingOrder(cells)) {
    out[id] = fall(cells[id]!, Object.values(out))
  }
  return out
}

/** Places `ids` in the given order left to right, starting a new row when the next does not fit. */
export function flow(
  ids: string[],
  sizes: Record<string, Size>,
  cols: number,
): CellMap {
  const out: CellMap = {}
  let x = 0
  let y = 0
  let rowHeight = 0
  for (const id of ids) {
    const size = sizes[id]!
    const w = Math.min(size.w, cols)
    if (x + w > cols) {
      x = 0
      y += rowHeight
      rowHeight = 0
    }
    out[id] = { x, y, w, h: size.h }
    x += w
    rowHeight = Math.max(rowHeight, size.h)
  }
  return compact(out)
}

/** The width a widget gets on a narrower grid: its share of the columns, never below the minimum. */
export function scaledWidth(
  w: number,
  fromCols: number,
  toCols: number,
  minW = 1,
): number {
  return Math.min(
    toCols,
    Math.max(minW, Math.ceil((w / fromCols) * toCols - 1e-9)),
  )
}

/** What a widget needs on a narrower grid than the wide one, which its width and height on `lg` cannot say. */
export interface Hint {
  /** The least width on the six-column grid. */
  minW?: number
  md?: { w?: number; h?: number }
  xs?: { w?: 1 | 2; h?: number }
}

export type Hints = Record<string, Hint>

/** The `md` and `xs` layouts for the same widgets in the order `lg` shows them. */
export function deriveLayout(
  lg: CellMap,
  target: Exclude<Breakpoint, 'lg'>,
  hints: Hints = {},
): CellMap {
  const cols = breakpoints[target].cols
  const ids = readingOrder(lg)
  const sizes: Record<string, Size> = {}
  for (const id of ids) {
    const cell = lg[id]!
    // On two columns only widgets of at least half the wide grid take the full width.
    const hint = hints[id]
    const w =
      target === 'xs'
        ? (hint?.xs?.w ?? (cell.w >= 6 ? 2 : 1))
        : (hint?.md?.w ??
          scaledWidth(cell.w, breakpoints.lg.cols, cols, hint?.minW))
    sizes[id] = { w, h: hint?.[target]?.h ?? cell.h }
  }
  return flow(ids, sizes, cols)
}

export function cellsOf(
  widgets: PlacedWidget[],
  breakpoint: Breakpoint,
): CellMap {
  return Object.fromEntries(
    widgets.map((widget) => [widget.id, { ...widget.layout[breakpoint] }]),
  )
}

export function withCells(
  widgets: PlacedWidget[],
  breakpoint: Breakpoint,
  cells: CellMap,
): PlacedWidget[] {
  return widgets.map((widget) =>
    cells[widget.id]
      ? {
          ...widget,
          layout: { ...widget.layout, [breakpoint]: { ...cells[widget.id]! } },
        }
      : widget,
  )
}

/** Re-derives every breakpoint that is not custom from `lg`. */
export function refreshDerived(
  widgets: PlacedWidget[],
  custom: Breakpoint[],
  hints: Hints = {},
): PlacedWidget[] {
  const lg = cellsOf(widgets, 'lg')
  let out = widgets
  for (const target of ['md', 'xs'] as const) {
    if (!custom.includes(target)) {
      out = withCells(out, target, deriveLayout(lg, target, hints))
    }
  }
  return out
}

/** Moves a widget to a cell, pushes whatever it lands on below it and closes the gaps around it. */
export function place(
  cells: CellMap,
  id: string,
  target: Cell,
  cols: number,
): CellMap {
  const next: CellMap = {
    ...cells,
    [id]: {
      ...target,
      x: Math.max(0, Math.min(target.x, cols - target.w)),
      y: Math.max(0, target.y),
    },
  }
  for (let guard = 0; guard < 500; guard++) {
    // The moved widget wins every collision; among the others the higher one does.
    const priority = [id, ...readingOrder(next).filter((entry) => entry !== id)]
    let pushed = false
    for (let i = 0; i < priority.length && !pushed; i++) {
      for (let j = i + 1; j < priority.length && !pushed; j++) {
        const keep = next[priority[i]!]!
        const other = next[priority[j]!]!
        if (overlaps(keep, other)) {
          next[priority[j]!] = { ...other, y: keep.y + keep.h }
          pushed = true
        }
      }
    }
    if (!pushed) break
  }
  return compactAround(next, id)
}

function compactAround(cells: CellMap, anchor: string): CellMap {
  const out: CellMap = { [anchor]: cells[anchor]! }
  for (const id of readingOrder(cells)) {
    if (id !== anchor) out[id] = fall(cells[id]!, Object.values(out))
  }
  return out
}

/** Rows a cell may start at and be high: far beyond any real dashboard, and a bound on every loop that walks the rows. */
export const MAX_ROW = 400
export const MAX_ROWS = 24

/**
 * Clamps the cells of a layout nobody here computed into the grid and the widgets' limits, and
 * resolves overlaps. A cell that is not a believable cell (not a number, or starting or growing
 * past `MAX_ROW` and `MAX_ROWS`) is left out of the result, so the caller places it again.
 */
export function sanitize(
  cells: CellMap,
  cols: number,
  limits: Record<string, Limits> = {},
): CellMap {
  const out: CellMap = {}
  for (const id of readingOrder(cells)) {
    const raw = cells[id]!
    const believable = [raw.x, raw.y, raw.w, raw.h].every(Number.isFinite)
    if (!believable || raw.y > MAX_ROW || raw.h > MAX_ROWS) continue
    const limit = limits[id]
    const maxW = Math.min(cols, limit?.max?.w ?? cols)
    const w = Math.max(
      Math.min(limit?.min.w ?? 1, cols),
      1,
      Math.min(maxW, Math.round(raw.w)),
    )
    const h = Math.max(
      limit?.min.h ?? 1,
      1,
      Math.min(limit?.max?.h ?? MAX_ROWS, Math.round(raw.h)),
    )
    const cell = {
      x: Math.max(0, Math.min(cols - w, Math.round(raw.x))),
      y: Math.max(0, Math.round(raw.y)),
      w,
      h,
    }
    for (const other of Object.values(out)) {
      if (overlaps(other, cell)) cell.y = other.y + other.h
    }
    out[id] = cell
  }
  return compact(out)
}

export interface Limits {
  min: Size
  max?: Size
}

export function moveBy(
  cells: CellMap,
  id: string,
  dx: number,
  dy: number,
  cols: number,
): CellMap {
  const cell = cells[id]
  if (!cell) return cells
  return place(cells, id, { ...cell, x: cell.x + dx, y: cell.y + dy }, cols)
}

export function resizeBy(
  cells: CellMap,
  id: string,
  dw: number,
  dh: number,
  cols: number,
  limits: Limits,
): CellMap {
  const cell = cells[id]
  if (!cell) return cells
  const maxW = Math.min(limits.max?.w ?? cols, cols - cell.x)
  const w = Math.max(limits.min.w, Math.min(maxW, cell.w + dw))
  const h = Math.max(limits.min.h, Math.min(limits.max?.h ?? 12, cell.h + dh))
  return place(cells, id, { ...cell, w, h }, cols)
}

const sizesOf = (cells: CellMap): Record<string, Size> =>
  Object.fromEntries(
    Object.entries(cells).map(([key, cell]) => [key, { w: cell.w, h: cell.h }]),
  )

/** Moves a widget to `index` in the reading order of a stacked breakpoint and re-flows. */
export function reorder(
  cells: CellMap,
  id: string,
  index: number,
  cols: number,
): CellMap {
  const ids = readingOrder(cells).filter((entry) => entry !== id)
  ids.splice(Math.max(0, Math.min(index, ids.length)), 0, id)
  return flow(ids, sizesOf(cells), cols)
}

/** Switches a widget between half and full width on the two-column grid. */
export function setStackedWidth(cells: CellMap, id: string, w: 1 | 2): CellMap {
  const sizes = sizesOf(cells)
  sizes[id] = { ...sizes[id]!, w }
  return flow(readingOrder(cells), sizes, breakpoints.xs.cols)
}

/** Appends a widget below everything on every breakpoint. */
export function appendLayout(
  widgets: PlacedWidget[],
  size: Size,
): WidgetLayout {
  const layout = {} as WidgetLayout
  for (const breakpoint of breakpointOrder) {
    const cols = breakpoints[breakpoint].cols
    const w =
      breakpoint === 'lg'
        ? size.w
        : breakpoint === 'md'
          ? scaledWidth(size.w, 12, cols)
          : size.w >= 6
            ? 2
            : 1
    const bottom = Math.max(
      0,
      ...widgets.map(
        (widget) => widget.layout[breakpoint].y + widget.layout[breakpoint].h,
      ),
    )
    layout[breakpoint] = { x: 0, y: bottom, w, h: size.h }
  }
  return layout
}

export function breakpointFor(width: number): Breakpoint {
  return breakpointOrder.find((name) => width >= breakpoints[name].min) ?? 'xs'
}
