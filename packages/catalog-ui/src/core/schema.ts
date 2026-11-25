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
}

function nameWithin(field: SchemaField, parent: SchemaField | undefined) {
  if (!parent) return field.path
  return field.path.startsWith(`${parent.path}.`)
    ? field.path.slice(parent.path.length + 1)
    : field.path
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
      ...(field.description ? { description: field.description } : {}),
      ...(group ? { group } : {}),
      ...(parent ? { parent: parent.path } : {}),
    }
    return [row, ...schemaRows(field.children ?? [], field)]
  })
}

/** The rows whose path or description holds the text, with the groups that lead to them. */
export function filterRows(rows: SchemaRow[], query: string) {
  const needle = query.trim().toLowerCase()
  if (!needle) return rows
  const byId = new Map(rows.map((row) => [row.id, row]))
  const keep = new Set<string>()
  for (const row of rows) {
    const matches =
      row.id.toLowerCase().includes(needle) ||
      (row.description ?? '').toLowerCase().includes(needle)
    if (!matches || row.group) continue
    for (
      let current: SchemaRow | undefined = row;
      current;
      current = current.parent ? byId.get(current.parent) : undefined
    ) {
      keep.add(current.id)
    }
  }
  return rows.filter((row) => keep.has(row.id))
}

/** Whether a path uses the notation that needs explaining: `*` for a wildcard key, `[*]` for array elements. */
export function usesWildcards(rows: SchemaRow[]) {
  return rows.some((row) => row.id.includes('*'))
}
