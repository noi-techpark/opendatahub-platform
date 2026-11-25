import { humanize } from '@opendatahub/catalog-ui'

export interface FeatureRow {
  key: string
  label: string
  value: string
}

// What a tile feature carries for the map itself, not for the person reading its details.
const internal = new Set([
  'title',
  'name',
  'Shortname',
  'kind',
  'data',
  'cluster',
  'count',
  'members',
  'geom_type',
])

/** The record attributes of a map feature, as labelled rows: scalars only, empty values left out. */
export function featureRows(
  properties: Record<string, unknown> | undefined,
): FeatureRow[] {
  return Object.entries(properties ?? {}).flatMap(([key, value]) => {
    if (internal.has(key)) return []
    if (!['string', 'number', 'boolean'].includes(typeof value)) return []
    const text = String(value).trim()
    if (text === '') return []
    return [{ key, label: humanize(key.replaceAll('_', ' ')), value: text }]
  })
}
