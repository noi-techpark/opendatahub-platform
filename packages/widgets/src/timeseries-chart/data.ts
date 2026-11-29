// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

export type Period = '24h' | '3d' | '5d'
export type Aggregation = 'none' | 'hour' | 'day' | 'week'
export type Statistic = 'mean' | 'min' | 'max' | 'sum'

export interface Measurement {
  scode: string
  sname?: string
  mvalue: number
  mvalidtime: string
}

export interface Point {
  t: number
  v: number
}

export interface Series {
  id: string
  label: string
  points: Point[]
}

const HOUR = 3_600_000
const DAY = 24 * HOUR
/** The anonymous timeseries API refuses a date range of more than five days, so five is the longest period. */
const periodMs: Record<Period, number> = { '24h': DAY, '3d': 3 * DAY, '5d': 5 * DAY }

export function periodRange(period: Period, now: Date): { from: Date; to: Date } {
  return { from: new Date(now.getTime() - (periodMs[period] ?? periodMs['3d'])), to: now }
}

/** Raw values come about every five minutes per station: beyond a day the effective grouping is at least hourly, so a chart never draws thousands of points per line. */
export function effectiveAggregation(period: Period, aggregation: Aggregation): Aggregation {
  if (period !== '24h' && aggregation === 'none') return 'hour'
  return aggregation
}

/** The timeseries API's flat representation; station codes are quoted, or numeric ones are cast to integers and the API answers 400: `/v2/flat/{stationType}/{dataType}/{from}/{to}`, filtered by station code. */
export function seriesUrl(apiBase: string, stationType: string, dataType: string, stations: string[], from: Date, to: Date): string {
  const base = apiBase.replace(/\/$/, '')
  const where = `scode.in.(${stations.map((code) => `"${code.replace(/["\\,]/g, '')}"`).join(',')})`
  const query = `where=${encodeURIComponent(where).replace(/%28/g, '(').replace(/%29/g, ')').replace(/%2C/g, ',')}&select=scode,sname,mvalue,mvalidtime&limit=-1&timezone=UTC`
  const path = [stationType, dataType, from.toISOString(), to.toISOString()].map(encodeURIComponent).join('/')
  return `${base}/v2/flat/${path}?${query}`
}

function bucketStart(t: number, aggregation: Aggregation): number {
  const date = new Date(t)
  date.setUTCMinutes(0, 0, 0)
  if (aggregation === 'hour') return date.getTime()
  date.setUTCHours(0)
  if (aggregation === 'day') return date.getTime()
  // ISO weeks start on Monday.
  const weekday = (date.getUTCDay() + 6) % 7
  return date.getTime() - weekday * DAY
}

function reduce(values: number[], statistic: Statistic): number {
  switch (statistic) {
    case 'min':
      return Math.min(...values)
    case 'max':
      return Math.max(...values)
    case 'sum':
      return values.reduce((a, b) => a + b, 0)
    default:
      return values.reduce((a, b) => a + b, 0) / values.length
  }
}

/** The API answers `2026-11-21 00:00:00.000+0000`, which is not ISO 8601 and not parsed by every engine. */
export function instant(value: string): string {
  return String(value).replace(' ', 'T').replace(/([+-]\d{2})(\d{2})$/, '$1:$2').replace(/\+00:00$/, 'Z')
}

export function toSeries(rows: Measurement[], aggregation: Aggregation, statistic: Statistic): Series[] {
  const byStation = new Map<string, { label: string; rows: Point[] }>()
  for (const row of rows) {
    const t = Date.parse(instant(row.mvalidtime))
    if (!Number.isFinite(t) || typeof row.mvalue !== 'number' || !Number.isFinite(row.mvalue)) continue
    const entry = byStation.get(row.scode) ?? { label: row.sname || row.scode, rows: [] }
    entry.rows.push({ t, v: row.mvalue })
    byStation.set(row.scode, entry)
  }
  return [...byStation].map(([id, { label, rows: points }]) => {
    points.sort((a, b) => a.t - b.t)
    if (aggregation === 'none') return { id, label, points }
    const buckets = new Map<number, number[]>()
    for (const point of points) {
      const key = bucketStart(point.t, aggregation)
      buckets.set(key, [...(buckets.get(key) ?? []), point.v])
    }
    return { id, label, points: [...buckets].map(([t, values]) => ({ t, v: reduce(values, statistic) })) }
  })
}

/** Rounded axis ticks covering [min, max]. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) return [min]
  const span = (max - min) / count
  const magnitude = 10 ** Math.floor(Math.log10(span))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= span) ?? span
  const ticks: number[] = []
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) ticks.push(Math.round(v / step) * step)
  return ticks
}

export interface Station {
  scode: string
  sname: string
}

/** Active stations of a type for the option form's picker, optionally those whose name matches `text` (case-insensitive regular expression with the text escaped). */
export function stationsUrl(apiBase: string, stationType: string, text = '', limit = 20): string {
  const filters = ['sactive.eq.true']
  const needle = text.trim().replace(/[\\^$.*+?()[\]{}|]/g, '\\$&').replace(/[",]/g, '')
  if (needle) filters.push(`sname.ire.${needle}`)
  const where = encodeURIComponent(filters.join(',')).replace(/%2C/g, ',').replace(/%28/g, '(').replace(/%29/g, ')')
  const count = Math.max(1, Math.min(Math.trunc(limit) || 20, 200))
  return `${apiBase.replace(/\/$/, '')}/v2/flat/${encodeURIComponent(stationType)}?select=scode,sname&where=${where}&distinct=true&limit=${count}`
}

/** The stations of a `stationsUrl` answer; anything that is not a station is left out, bad input gives none. */
export function parseStations(body: unknown): Station[] {
  const data = typeof body === 'object' && body !== null ? (body as { data?: unknown }).data : undefined
  if (!Array.isArray(data)) return []
  const seen = new Set<string>()
  const out: Station[] = []
  for (const row of data) {
    if (typeof row !== 'object' || row === null) continue
    const { scode, sname } = row as Record<string, unknown>
    if ((typeof scode !== 'string' && typeof scode !== 'number') || seen.has(String(scode))) continue
    seen.add(String(scode))
    out.push({ scode: String(scode), sname: typeof sname === 'string' && sname ? sname : String(scode) })
  }
  return out
}
