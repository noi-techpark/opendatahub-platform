import { formatPeriod } from './format.ts'
import type { TimeseriesObservation } from './types.ts'

export type TimeseriesRow = {
  name: string
  unit: string
  description: string
  type: string
  /** The measurement periods of the series, shortest first, written as "5 min". */
  every: string
  /** The address of the series; empty when the catalog gave none. */
  url: string
}

/**
 * A distribution lists one observation per name and period; a person reads one row per name. The
 * unit, description and address are the first the observations give.
 */
export function groupTimeseries(
  observations: TimeseriesObservation[],
): TimeseriesRow[] {
  const byName = new Map<string, TimeseriesRow & { periods: number[] }>()
  for (const item of observations) {
    const row = byName.get(item.name) ?? {
      name: item.name,
      unit: '',
      description: '',
      type: item.type,
      every: '',
      url: '',
      periods: [],
    }
    row.unit ||= item.unit
    row.description ||= item.description ?? ''
    row.url ||= item.url ?? ''
    if (!row.periods.includes(item.period)) row.periods.push(item.period)
    byName.set(item.name, row)
  }
  return [...byName.values()].map(({ periods, ...row }) => ({
    ...row,
    every: periods
      .sort((a, b) => a - b)
      .map(formatPeriod)
      .join(', '),
  }))
}
