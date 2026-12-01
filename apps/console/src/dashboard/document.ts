import { migrateEntries } from './migrate.ts'
import { hintsOf, manifestById } from './manifests.ts'
import { storedOptions } from './options.ts'
import { isStoreWidget, storeRefOf } from './store-ref.ts'
import { flow, refreshDerived, sanitize, withCells } from './layout.ts'
import type { CellMap } from './layout.ts'
import { breakpointOrder, breakpoints } from './types.ts'
import type {
  Breakpoint,
  Cell,
  LayoutContext,
  DashboardDoc,
  PlacedWidget,
  Pinned,
  Size,
  StoreRef,
  WidgetManifest,
} from './types.ts'

/** IAM refuses a namespace over 64 KiB; the console stops a little earlier and says why. */
export const MAX_DOCUMENT_BYTES = 60 * 1024

export type ParsedDocument =
  | { ok: true; doc: DashboardDoc }
  | { ok: false; reason: 'unsupported' | 'malformed' }

type Lookup = (id: string) => WidgetManifest | undefined

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isCell = (value: unknown): value is Cell =>
  isObject(value) &&
  ['x', 'y', 'w', 'h'].every(
    (key) => typeof value[key] === 'number' && Number.isFinite(value[key]),
  )

const isBreakpoint = (value: unknown): value is Breakpoint =>
  typeof value === 'string' && value in breakpoints

function pinnedOf(value: unknown): Pinned | undefined {
  if (!isObject(value)) return undefined
  const { tool, kind, at } = value
  if (typeof tool !== 'string' || typeof kind !== 'string') return undefined
  return { tool, kind, at: typeof at === 'string' ? at : '' }
}

interface Draft {
  id: string
  type: string
  options: PlacedWidget['options']
  cells: Partial<Record<Breakpoint, Cell>>
  pinned?: Pinned
  store?: StoreRef
}

function draftOf(
  entry: unknown,
  index: number,
  seen: Set<string>,
  lookup: Lookup,
): Draft | undefined {
  if (!isObject(entry) || typeof entry.type !== 'string' || !entry.type) {
    return undefined
  }
  const requested = typeof entry.id === 'string' ? entry.id.slice(0, 64) : ''
  const id = requested && !seen.has(requested) ? requested : `w-${index}`
  seen.add(id)
  const manifest = lookup(entry.type)
  const rawOptions = isObject(entry.options) ? entry.options : {}
  const layout = isObject(entry.layout) ? entry.layout : {}
  const cells: Draft['cells'] = {}
  for (const breakpoint of breakpointOrder) {
    const cell = layout[breakpoint]
    if (isCell(cell)) cells[breakpoint] = cell
  }
  return {
    id,
    type: entry.type,
    // A widget the catalogue no longer lists keeps its options, so nothing is lost if it returns.
    options: manifest
      ? storedOptions(manifest, rawOptions).options
      : { ...rawOptions },
    cells,
    pinned: pinnedOf(entry.pinned),
    store: isStoreWidget({ type: entry.type })
      ? storeRefOf(entry.store)
      : undefined,
  }
}

const defaultSize = (type: string, lookup: Lookup): Size =>
  lookup(type)?.defaultSize ?? { w: 4, h: 3 }

/**
 * Reads the stored value of `console.dashboard`. It is untrusted data: options are corrected
 * against the widget's schema, cells are clamped into the grid and overlaps resolved, breakpoints
 * that were not arranged by hand are derived again from `lg`. An unknown widget is kept and shown
 * as unavailable. A document of another schema is refused instead of being guessed at.
 */
export function parseDocument(
  raw: unknown,
  lookup: Lookup = manifestById,
  context?: LayoutContext,
): ParsedDocument {
  if (!isObject(raw) || !Array.isArray(raw.widgets)) {
    return { ok: false, reason: 'malformed' }
  }
  if (raw.schema !== 1) return { ok: false, reason: 'unsupported' }
  const seen = new Set<string>()
  const drafts = migrateEntries(raw.widgets, context)
    .map((entry, index) => draftOf(entry, index, seen, lookup))
    .filter((draft): draft is Draft => draft !== undefined)
  const custom = (Array.isArray(raw.custom) ? raw.custom : []).filter(
    (name): name is Exclude<Breakpoint, 'lg'> =>
      isBreakpoint(name) && name !== 'lg',
  )

  const sizes = Object.fromEntries(
    drafts.map((draft) => [draft.id, defaultSize(draft.type, lookup)]),
  )
  const limits = Object.fromEntries(
    drafts.map((draft) => {
      const manifest = lookup(draft.type)
      return [
        draft.id,
        { min: manifest?.minSize ?? { w: 1, h: 1 }, max: manifest?.maxSize },
      ]
    }),
  )
  const stored: CellMap = Object.fromEntries(
    drafts.flatMap((draft) =>
      draft.cells.lg ? [[draft.id, draft.cells.lg]] : [],
    ),
  )
  const placed = sanitize(stored, breakpoints.lg.cols, limits)
  // A widget without a believable cell is placed again, below what was kept.
  const missing = drafts.filter((draft) => !placed[draft.id]).map((d) => d.id)
  const bottom = Math.max(0, ...Object.values(placed).map((c) => c.y + c.h))
  const flowed = flow(missing, sizes, breakpoints.lg.cols)
  const lg: CellMap = {
    ...placed,
    ...Object.fromEntries(
      Object.entries(flowed).map(([id, cell]) => [
        id,
        { ...cell, y: cell.y + bottom },
      ]),
    ),
  }
  const placeholder = { x: 0, y: 0, w: 1, h: 1 }
  let widgets: PlacedWidget[] = drafts.map((draft) => ({
    id: draft.id,
    type: draft.type,
    options: draft.options,
    layout: { lg: lg[draft.id]!, md: placeholder, xs: placeholder },
    ...(draft.pinned ? { pinned: draft.pinned } : {}),
    ...(draft.store ? { store: draft.store } : {}),
  }))
  // A hand-arranged layout that does not cover every widget with believable cells cannot be
  // trusted: it is derived again.
  const arranged: Exclude<Breakpoint, 'lg'>[] = []
  for (const target of custom) {
    if (drafts.length === 0 || !drafts.every((draft) => draft.cells[target])) {
      continue
    }
    const own: CellMap = Object.fromEntries(
      drafts.map((draft) => [draft.id, draft.cells[target]!]),
    )
    const clean = sanitize(own, breakpoints[target].cols)
    if (Object.keys(clean).length !== drafts.length) continue
    widgets = withCells(widgets, target, clean)
    arranged.push(target)
  }
  return {
    ok: true,
    doc: {
      schema: 1,
      updatedAt:
        typeof raw.updatedAt === 'string'
          ? raw.updatedAt
          : new Date(0).toISOString(),
      custom: arranged,
      widgets: refreshDerived(
        widgets,
        arranged,
        hintsOf(widgets, lookup, context),
      ),
    },
  }
}

export function emptyDocument(): DashboardDoc {
  return {
    schema: 1,
    updatedAt: new Date(0).toISOString(),
    custom: [],
    widgets: [],
  }
}

/** The value to write: the draft with the time of this save. */
export function serialize(
  widgets: PlacedWidget[],
  custom: Breakpoint[],
  now: Date = new Date(),
): DashboardDoc {
  return { schema: 1, updatedAt: now.toISOString(), custom, widgets }
}

export const documentBytes = (doc: DashboardDoc): number =>
  new TextEncoder().encode(JSON.stringify(doc)).length
