import type { SchemaField } from './types.ts'

/**
 * A field of the schema, the nested fields of the API flattened into one list in reading order.
 * `parent` names the group a field sits in, so a table can fold and indent by it.
 */
export interface SchemaRow {
  /** The dotted path, unique in the schema. */
  id: string
  /** The path below the parent: the part a reader needs inside its group. */
  name: string
  type: string
  description?: string
  /** Set on fields that have children. */
  group?: 'object' | 'array'
  parent?: string
  /** The share of records without a value, 0 to 100, to one decimal. */
  nullPercent: number
  distinct: number
  /** The source's API document marks the field deprecated; its children carry their own flag. */
  deprecated?: boolean
  /** The most frequent values with their counts, most frequent first. */
  topValues: { value: string; count: number }[]
}

// `Items[]` inside `Items` is `[]`, `Items[].Name` inside `Items[]` is `Name`, `Title.*` inside `Title` is `*`.
function nameWithin(field: SchemaField, parent: SchemaField | undefined) {
  if (!parent || !field.path.startsWith(parent.path)) return field.path
  return field.path.slice(parent.path.length).replace(/^\./, '') || field.path
}

function groupOf(field: SchemaField): SchemaRow['group'] {
  const nested = (field.children ?? []).length > 0
  if (nested && (field.type === 'object' || field.type === 'array')) {
    return field.type
  }
  return undefined
}

export function schemaRows(
  fields: SchemaField[],
  parent?: SchemaField,
): SchemaRow[] {
  return fields.flatMap((field) => {
    const group = groupOf(field)
    const row: SchemaRow = {
      id: field.path,
      name: nameWithin(field, parent),
      type: field.type,
      nullPercent: Math.round((100 - field.fillPercentage) * 10) / 10,
      distinct: field.distinctCount,
      topValues: field.topValues.map((top) => ({
        value: String(top.value),
        count: top.count,
      })),
      ...(field.deprecated ? { deprecated: true } : {}),
      ...(field.description ? { description: field.description } : {}),
      ...(group ? { group } : {}),
      ...(parent ? { parent: parent.path } : {}),
    }
    return [row, ...schemaRows(field.children ?? [], field)]
  })
}

/** A field without a value in any record. */
export const isEmptyRow = (row: Pick<SchemaRow, 'nullPercent'>) =>
  row.nullPercent >= 100

export interface SchemaFacts {
  fields: number
  withData: number
  empty: number
  deprecated: number
}

export function schemaFacts(rows: SchemaRow[]): SchemaFacts {
  const empty = rows.filter(isEmptyRow).length
  return {
    fields: rows.length,
    withData: rows.length - empty,
    empty,
    deprecated: rows.filter((row) => row.deprecated).length,
  }
}

export interface SchemaViewOptions {
  query: string
  hideEmpty: boolean
  hideDeprecated: boolean
  /** The field a link points at: it is shown, with the fields that lead to it, whatever the filters say. */
  field?: string
}

function matchesQuery(row: SchemaRow, needle: string) {
  return (
    row.id.toLowerCase().includes(needle) ||
    (row.description ?? '').toLowerCase().includes(needle) ||
    row.topValues.some((top) => top.value.toLowerCase().includes(needle))
  )
}

/**
 * The rows a reader sees: those matching the text, with the fields that lead to them, minus what the
 * filters hide; a hidden field takes its nested fields with it. `hiddenMatches` counts the matches the
 * filters keep out of view, so the page can say so.
 */
export function schemaView(rows: SchemaRow[], options: SchemaViewOptions) {
  const needle = options.query.trim().toLowerCase()
  const byId = new Map(rows.map((row) => [row.id, row]))
  const ancestry = (row: SchemaRow | undefined) => {
    const chain: SchemaRow[] = []
    for (let at = row; at; at = at.parent ? byId.get(at.parent) : undefined) {
      chain.push(at)
    }
    return chain
  }
  const linked = new Set(
    ancestry(byId.get(options.field ?? '')).map((r) => r.id),
  )
  const hidden = (row: SchemaRow) =>
    !linked.has(row.id) &&
    ((options.hideEmpty && isEmptyRow(row)) ||
      (options.hideDeprecated && row.deprecated === true))
  const reachable = (row: SchemaRow) => !ancestry(row).some(hidden)

  const matching = needle ? rows.filter((row) => matchesQuery(row, needle)) : []
  const keep = new Set<string>()
  if (needle) {
    for (const row of matching) {
      if (!reachable(row)) continue
      for (const link of ancestry(row)) keep.add(link.id)
    }
    for (const id of linked) keep.add(id)
  }
  const shown = rows.filter(
    (row) => reachable(row) && (!needle || keep.has(row.id)),
  )
  const hiddenMatches = matching.filter((row) => !reachable(row)).length
  return {
    rows: shown,
    matches: matching.length - hiddenMatches,
    hiddenMatches,
  }
}

/** Whether a path uses the notation that needs explaining: `*` for a wildcard key, `[]` for the elements of a list. */
export function usesWildcards(rows: SchemaRow[]) {
  return rows.some((row) => row.id.includes('*') || row.id.includes('[]'))
}
