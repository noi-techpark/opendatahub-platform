import type { SchemaField } from './types.ts'

/** A field of the schema, the nested fields of the API flattened into one list. */
export interface SchemaRow {
  /** The dotted path, unique in the schema. */
  path: string
  /** How deeply the field is nested; the top level is 0. */
  depth: number
  type: string
  description: string
  fillPercentage: number
  distinctCount: number
}

export function schemaRows(fields: SchemaField[], depth = 0): SchemaRow[] {
  return fields.flatMap((field) => [
    {
      path: field.path,
      depth,
      type: field.type,
      description: field.description ?? '',
      fillPercentage: field.fillPercentage,
      distinctCount: field.distinctCount,
    },
    ...schemaRows(field.children ?? [], depth + 1),
  ])
}

/** The rows whose path or description holds the text. */
export function filterRows(rows: SchemaRow[], query: string) {
  const needle = query.trim().toLowerCase()
  if (!needle) return rows
  return rows.filter(
    (row) =>
      row.path.toLowerCase().includes(needle) ||
      row.description.toLowerCase().includes(needle),
  )
}
