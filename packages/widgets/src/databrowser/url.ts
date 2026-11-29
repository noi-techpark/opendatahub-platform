// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

export type FilterOperator =
  'eq' | 'ne' | 'gt' | 'ge' | 'lt' | 'le' | 'in' | 'like'

export interface TableFilter {
  field: string
  operator: FilterOperator
  value: string
}

export interface TableButton {
  label: string
  dataset: string
  filters?: TableFilter[]
  rawFilter?: string
  columns?: string[]
  sort?: string
}

const datasetPath = /^[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)+$/
const distributionId = /^[a-z0-9]+(-[a-z0-9]+)*(\.[a-z0-9]+(-[a-z0-9]+)*)+$/
const fieldName = /^[A-Za-z0-9_.[\]-]+$/

const bare = /^(true|false|null|-?\d+(\.\d+)?)$/

function literal(value: string) {
  if (bare.test(value)) return value
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

/** One Databrowser filter expression, `eq(Active,true)` or `in(Type,"Hotel","B&B")`. Null when the filter is unusable. */
export function filterExpression(filter: TableFilter): string | null {
  const field = filter.field.trim()
  const value = filter.value.trim()
  if (!fieldName.test(field) || value === '') return null
  if (filter.operator === 'in') {
    const values = value
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
    return values.length
      ? `in(${field},${values.map(literal).join(',')})`
      : null
  }
  return `${filter.operator}(${field},${literal(value)})`
}

function isLocalhost(hostname: string) {
  return (
    hostname === 'localhost' ||
    (hostname.endsWith('.localhost') && hostname.length > '.localhost'.length)
  )
}

/** The Databrowser address of a table view, or null when the dataset is neither a dataset path nor a distribution id. */
export function tableUrl(baseUrl: string, button: TableButton): string | null {
  let base: URL
  try {
    base = new URL(baseUrl)
  } catch {
    return null
  }
  if (
    base.protocol !== 'https:' &&
    !(base.protocol === 'http:' && isLocalhost(base.hostname))
  )
    return null
  const dataset = button.dataset.trim()
  let path: string
  if (
    datasetPath.test(dataset) &&
    !dataset.split('/').some((segment) => /^\.+$/.test(segment))
  ) {
    path = `/dataset/table/${dataset.split('/').map(encodeURIComponent).join('/')}`
  } else if (distributionId.test(dataset)) {
    path = `/catalog/distributions/${encodeURIComponent(dataset)}`
  } else {
    return null
  }
  const params = new URLSearchParams()
  const expressions = (button.filters ?? [])
    .map(filterExpression)
    .filter((e): e is string => e !== null)
  if (expressions.length === 1) params.set('rawfilter', expressions[0]!)
  else if (expressions.length > 1)
    params.set('rawfilter', `and(${expressions.join(',')})`)
  else if (button.rawFilter) params.set('rawfilter', button.rawFilter)
  const columns = (button.columns ?? []).map((c) => c.trim()).filter(Boolean)
  if (columns.length) params.set('fields', columns.join(','))
  if (button.sort?.trim()) params.set('rawsort', button.sort.trim())
  const query = params
    .toString()
    .replace(/%28/g, '(')
    .replace(/%29/g, ')')
    .replace(/%2C/g, ',')
  return `${base.origin}${path}${query ? `?${query}` : ''}`
}
