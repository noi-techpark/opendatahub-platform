export const chartPresets = ['24h', '3d', '5d'] as const

/** What is wrong with the payload of a `databrowser`/`chart` pin; the console words it. */
export type ChartProblem =
  | { code: 'range-missing' }
  | { code: 'range-form' }
  | { code: 'range-preset' }
  | { code: 'range-date'; field: 'from' | 'to' }
  | { code: 'range-order' }
  | { code: 'series-missing' }
  | { code: 'series-entry'; index: number; field: string }
  | { code: 'title' }

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== ''

// A time with no zone would be read in the reader's own, so a moment needs one; a bare date is UTC.
const iso =
  /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2}))?$/

const moment = (value: unknown): number | undefined => {
  if (typeof value !== 'string' || !iso.test(value)) return undefined
  const at = Date.parse(value)
  return Number.isFinite(at) ? at : undefined
}

function rangeProblem(range: unknown): ChartProblem | undefined {
  if (!isObject(range)) return { code: 'range-missing' }
  const hasPreset = 'preset' in range
  const hasWindow = 'from' in range || 'to' in range
  if (hasPreset === hasWindow) return { code: 'range-form' }
  if (hasPreset) {
    return (chartPresets as readonly unknown[]).includes(range.preset)
      ? undefined
      : { code: 'range-preset' }
  }
  const from = moment(range.from)
  const to = moment(range.to)
  if (from === undefined) return { code: 'range-date', field: 'from' }
  if (to === undefined) return { code: 'range-date', field: 'to' }
  return from < to ? undefined : { code: 'range-order' }
}

function seriesProblem(series: unknown): ChartProblem | undefined {
  if (!Array.isArray(series) || series.length === 0) {
    return { code: 'series-missing' }
  }
  for (const [index, entry] of series.entries()) {
    const fail = (field: string): ChartProblem => ({
      code: 'series-entry',
      index,
      field,
    })
    if (!isObject(entry)) return fail('series')
    for (const field of [
      'distribution',
      'stationType',
      'station',
      'dataType',
    ]) {
      if (!isText(entry[field])) return fail(field)
    }
    const { period } = entry
    if (period !== undefined && !(typeof period === 'number' && period > 0)) {
      return fail('period')
    }
  }
  return undefined
}

/**
 * Checks the payload of a `databrowser`/`chart` pin: an optional title, a range that is a preset or
 * two moments in order, and at least one series that names its distribution, station type,
 * station and data type. Returns the first problem, or nothing for a payload that is fine.
 */
export function chartProblem(payload: unknown): ChartProblem | undefined {
  if (!isObject(payload)) return { code: 'range-missing' }
  if (payload.title !== undefined && typeof payload.title !== 'string') {
    return { code: 'title' }
  }
  return rangeProblem(payload.range) ?? seriesProblem(payload.series)
}
