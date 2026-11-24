export const REF_DRAG_TYPE = 'application/x-opendatahub-ref'

export type ViewMode = 'schema' | 'table' | 'json'

export interface SchemaRow {
  // The reference path without `${}`, `steps.fetch.outputs.records`.
  path: string
  // What the row is called, the last segment of the path.
  name: string
  type: string
  depth: number
  description?: string
  // A value the flow names although the step type does not declare it.
  undeclared?: boolean
  required?: boolean
}

const MAX_DEPTH = 3
const MAX_ROWS = 60

export function typeOfValue(value: unknown): string {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'list'
  if (typeof value === 'number')
    return Number.isInteger(value) ? 'integer' : 'number'
  return typeof value
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// The fields of a JSON value as rows: an object lists its keys, a list of objects the keys of
// its first entries; deeper levels are cut so a record stays one screen.
export function rowsOf(value: unknown, base: string): SchemaRow[] {
  const found: SchemaRow[] = []
  const walk = (current: unknown, path: string, depth: number) => {
    if (found.length >= MAX_ROWS || depth > MAX_DEPTH) return
    const fields = isObject(current)
      ? current
      : Array.isArray(current) && isObject(current[0])
        ? mergeFields(current)
        : undefined
    if (!fields) return
    for (const [name, child] of Object.entries(fields)) {
      if (found.length >= MAX_ROWS) return
      const childPath = `${path}.${name}`
      found.push({
        path: childPath,
        name,
        type: typeOfValue(child),
        depth,
      })
      if (isObject(child)) walk(child, childPath, depth + 1)
    }
  }
  walk(value, base, 0)
  return found
}

function mergeFields(list: unknown[]): Record<string, unknown> {
  const merged: Record<string, unknown> = {}
  for (const entry of list.slice(0, 20)) {
    if (!isObject(entry)) continue
    for (const [name, child] of Object.entries(entry))
      if (!(name in merged) || merged[name] === null) merged[name] = child
  }
  return merged
}

// One JSON value per line, as the entity and GeoJSONSeq files are written; a line that does not
// parse ends the list, as a sample may be cut in the middle of a line.
export function parseLines(text: string): unknown[] {
  const rows: unknown[] = []
  for (const line of text.split('\n')) {
    const trimmed = (line.startsWith('\u001e') ? line.slice(1) : line).trim()
    if (!trimmed) continue
    try {
      rows.push(JSON.parse(trimmed))
    } catch {
      break
    }
  }
  return rows
}

export interface Table {
  columns: string[]
  rows: string[][]
}

const MAX_COLUMNS = 12
const MAX_ROWS_SHOWN = 20

function cell(value: unknown): string {
  if (value === undefined || value === null) return ''
  if (typeof value === 'string') return value
  return JSON.stringify(value)
}

// Nested objects become dotted columns one level down, so a feature shows its properties.
function flatten(entry: unknown): Record<string, unknown> {
  if (!isObject(entry)) return { value: entry }
  const flat: Record<string, unknown> = {}
  for (const [name, child] of Object.entries(entry)) {
    if (isObject(child) && Object.keys(child).length <= 12) {
      for (const [inner, leaf] of Object.entries(child)) {
        flat[`${name}.${inner}`] = leaf
      }
    } else {
      flat[name] = child
    }
  }
  return flat
}

export function tableOf(value: unknown): Table | undefined {
  const list = Array.isArray(value) ? value : isObject(value) ? [value] : []
  if (list.length === 0) return undefined
  const flat = list.slice(0, MAX_ROWS_SHOWN).map(flatten)
  const columns: string[] = []
  for (const entry of flat)
    for (const name of Object.keys(entry))
      if (!columns.includes(name) && columns.length < MAX_COLUMNS)
        columns.push(name)
  return {
    columns,
    rows: flat.map((entry) => columns.map((name) => cell(entry[name]))),
  }
}
