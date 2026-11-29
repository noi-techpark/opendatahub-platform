import type { TableFilter } from '@opendatahub/widgets/core'

/** What a Databrowser table address says: the table, and the view of it that is filtered, sorted and limited to some columns. Null for any other address. */
export function tableOfUrl(address: string) {
  let url: URL
  try {
    url = new URL(address)
  } catch {
    return null
  }
  const table = /^\/dataset\/table\/(.+)$/.exec(url.pathname)
  const catalog = /^\/catalog\/distributions\/([^/]+)$/.exec(url.pathname)
  const raw = table?.[1] ?? catalog?.[1]
  if (!raw) return null
  let dataset: string
  try {
    dataset = decodeURIComponent(raw)
  } catch {
    return null
  }
  const fields = url.searchParams.get('fields')
  return {
    dataset,
    rawFilter: url.searchParams.get('rawfilter') ?? '',
    columns: fields ? fields.split(',') : [],
    sort: url.searchParams.get('rawsort') ?? '',
  }
}

export const strings = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : []

export const tableFilters = (value: unknown): TableFilter[] =>
  (Array.isArray(value) ? value : []).filter(
    (entry): entry is TableFilter =>
      typeof entry === 'object' &&
      entry !== null &&
      typeof (entry as TableFilter).field === 'string' &&
      typeof (entry as TableFilter).operator === 'string' &&
      typeof (entry as TableFilter).value === 'string',
  )
