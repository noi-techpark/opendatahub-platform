import { breakpointOrder } from './types.ts'
import type { Breakpoint } from './types.ts'

/** The widget that held several buttons, until a link became one widget of its own. */
const OLD_LINKS = 'odh-databrowser-links'
const LINK = 'console.databrowser-link'
const HEADING = 'console.section-title'
/** What the old widget was called until the person changed it. */
const DEFAULT_TITLE = 'Databrowser'

/** Cells a migrated link takes on each breakpoint: a quarter of the wide grid, half of the narrower ones. */
const tile: Record<Breakpoint, { w: number; h: number }> = {
  lg: { w: 4, h: 2 },
  md: { w: 3, h: 2 },
  xs: { w: 1, h: 2 },
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const text = (value: unknown): string =>
  typeof value === 'string' ? value : ''

function linkOptions(button: Record<string, unknown>) {
  return {
    title: '',
    label: text(button.label),
    dataset: text(button.dataset),
    filters: Array.isArray(button.filters) ? button.filters : [],
    rawFilter: text(button.rawFilter),
    columns: Array.isArray(button.columns) ? button.columns : [],
    sort: text(button.sort),
  }
}

/** The cell of link `index` inside the cell the old widget had, row by row; what does not fit goes below it. */
function cellOf(
  parent: unknown,
  breakpoint: Breakpoint,
  index: number,
  rowsAbove = 0,
) {
  if (!isObject(parent)) return undefined
  const { x, y, w } = parent
  if (![x, y, w].every((value) => typeof value === 'number')) return undefined
  const size = tile[breakpoint]
  const perRow = Math.max(1, Math.floor((w as number) / size.w))
  return {
    x: (x as number) + (index % perRow) * size.w,
    y: (y as number) + rowsAbove + Math.floor(index / perRow) * size.h,
    ...size,
  }
}

/** A heading one row high over the whole width the old widget had, on each breakpoint. */
function headingLayout(layout: Record<string, unknown>) {
  return Object.fromEntries(
    breakpointOrder.flatMap((breakpoint) => {
      const parent = layout[breakpoint]
      if (!isObject(parent)) return []
      const { x, y, w } = parent
      if (![x, y, w].every((value) => typeof value === 'number')) return []
      return [[breakpoint, { x, y, w, h: 1 }]]
    }),
  )
}

/**
 * The old widget's title is kept when the person changed it: on the link when there is one, and
 * as a section title over the links when there are several.
 */
function split(entry: Record<string, unknown>): unknown[] {
  const options = isObject(entry.options) ? entry.options : {}
  const buttons = (Array.isArray(options.buttons) ? options.buttons : [])
    .filter(isObject)
    .slice(0, 8)
  const layout = isObject(entry.layout) ? entry.layout : {}
  const id = typeof entry.id === 'string' ? entry.id.slice(0, 56) : 'links'
  const title = text(options.title).trim().slice(0, 80)
  const named = title !== '' && title !== DEFAULT_TITLE
  const heading = named && buttons.length > 1
  const links = buttons.map((button, index) => ({
    id: index === 0 ? entry.id : `${id}-${index + 1}`,
    type: LINK,
    options: {
      ...linkOptions(button),
      ...(named && !heading ? { title: title.slice(0, 60) } : {}),
    },
    layout: Object.fromEntries(
      breakpointOrder.flatMap((breakpoint) => {
        const cell = cellOf(
          layout[breakpoint],
          breakpoint,
          index,
          heading ? 1 : 0,
        )
        return cell ? [[breakpoint, cell]] : []
      }),
    ),
    ...(index === 0 && entry.pinned !== undefined
      ? { pinned: entry.pinned }
      : {}),
  }))
  if (!heading) return links
  return [
    {
      id: `${id}-title`,
      type: HEADING,
      options: { title, description: '' },
      layout: headingLayout(layout),
    },
    ...links,
  ]
}

/**
 * Brings what an older console stored up to what this one reads. A Databrowser links widget held
 * a list of buttons; each button becomes a link widget in the place the old one had, the first
 * with its id; a title the person gave it is kept (see `split`). Nothing is written back until the person saves.
 */
export function migrateEntries(entries: unknown[]): unknown[] {
  return entries.flatMap((entry) =>
    isObject(entry) && entry.type === OLD_LINKS ? split(entry) : [entry],
  )
}
