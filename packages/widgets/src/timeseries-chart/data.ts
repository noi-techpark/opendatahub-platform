// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Options } from '../schema.ts'

export type Period = '24h' | '3d' | '5d'
export type Aggregation = 'none' | 'hour' | 'day' | 'week'
export type Statistic = 'mean' | 'min' | 'max' | 'sum'

/** A row of the timeseries API's flat representation, as `seriesUrl` selects it. */
export interface Measurement {
  scode: string
  sname?: string
  mvalue: number
  mvalidtime: string
  /** Seconds between two values, as the API knows the measurement. */
  mperiod?: number
  tunit?: string
}

export interface Point {
  t: number
  value: number
}

/** One line of the chart: one measurement of one station. The shape of the design system's number series. */
export interface Line {
  key: string
  kind: 'number'
  label: string
  detail: string
  /** The station code: tells apart two stations of the same name. */
  code: string
  unit: string
  period: number
  points: Point[]
}

/** One measurement of one station that the chart is to draw. */
export interface Selection {
  stationType: string
  dataType: string
  station: string
  /** The catalog's dataset the series came from, when the pin that made the chart says so. */
  dataset?: string
  /** Seconds between two raw values, when the pin knows it better than the API. */
  period?: number
}

/** The selections of one request: a measurement of one station type, for its stations. */
export interface Group {
  stationType: string
  dataType: string
  stations: string[]
}

const HOUR = 3_600_000
const DAY = 24 * HOUR
/** The anonymous timeseries API refuses a date range of more than five days, so five is the longest period. */
export const longestRange = 5 * DAY
const periodMs: Record<Period, number> = {
  '24h': DAY,
  '3d': 3 * DAY,
  '5d': 5 * DAY,
}
const defaultPeriod = 600
const bucketSeconds: Record<Exclude<Aggregation, 'none'>, number> = {
  hour: 3600,
  day: 86_400,
  week: 604_800,
}

export function periodRange(
  period: Period,
  now: Date,
): { from: Date; to: Date } {
  return {
    from: new Date(now.getTime() - (periodMs[period] ?? periodMs['3d'])),
    to: now,
  }
}

const instantOf = (value: unknown) =>
  typeof value === 'string' ? Date.parse(value) : Number.NaN

export interface Range {
  from: Date
  to: Date
  /** The `from` and `to` of the options, not the last period up to now. */
  absolute: boolean
}

/**
 * The window of the chart: the absolute `from` and `to` of the options when they are both valid and in
 * order and no longer than the API gives, else the last `period` up to now.
 */
export function rangeOf(options: Options, now: Date): Range {
  const from = instantOf(options.from)
  const to = instantOf(options.to)
  if (
    Number.isFinite(from) &&
    Number.isFinite(to) &&
    from < to &&
    to - from <= longestRange
  ) {
    return { from: new Date(from), to: new Date(to), absolute: true }
  }
  return { ...periodRange(options.period as Period, now), absolute: false }
}

/** Raw values come about every five minutes per station: beyond a day the effective grouping is at least hourly, so a chart never draws thousands of points per line. */
export function effectiveAggregation(
  period: Period,
  aggregation: Aggregation,
): Aggregation {
  if (period !== '24h' && aggregation === 'none') return 'hour'
  return aggregation
}

/** The same for a window that is not one of the periods. */
export function aggregationFor(
  range: { from: Date; to: Date },
  aggregation: Aggregation,
): Aggregation {
  return range.to.getTime() - range.from.getTime() > DAY &&
    aggregation === 'none'
    ? 'hour'
    : aggregation
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

/** What the options ask for: the `series` of a pin when it has any, else the one measurement for the `stations`. */
export function selectionsOf(options: Options): Selection[] {
  const series = Array.isArray(options.series) ? options.series : []
  const fromSeries = series.flatMap((entry): Selection[] => {
    const item = (
      typeof entry === 'object' && entry !== null ? entry : {}
    ) as Record<string, unknown>
    const station = text(item.station)
    const stationType = text(item.stationType)
    const dataType = text(item.dataType)
    if (!station || !stationType || !dataType) return []
    const dataset = text(item.dataset)
    const period =
      typeof item.period === 'number' && item.period > 0
        ? item.period
        : undefined
    return [
      {
        stationType,
        dataType,
        station,
        ...(dataset ? { dataset } : {}),
        ...(period ? { period } : {}),
      },
    ]
  })
  if (fromSeries.length > 0) return fromSeries
  const stations = Array.isArray(options.stations)
    ? options.stations.map(text).filter(Boolean)
    : []
  return stations.map((station) => ({
    station,
    stationType: String(options.stationType),
    dataType: String(options.dataType),
  }))
}

/** The requests that fetch the selections: one for each measurement of a station type, for all its stations. */
export function groupsOf(selections: Selection[]): Group[] {
  const groups = new Map<string, Group>()
  for (const { stationType, dataType, station } of selections) {
    const key = `${stationType}/${dataType}`
    const group = groups.get(key) ?? { stationType, dataType, stations: [] }
    if (!group.stations.includes(station)) group.stations.push(station)
    groups.set(key, group)
  }
  return [...groups.values()]
}

/** The timeseries API's flat representation; station codes are quoted, or numeric ones are cast to integers and the API answers 400: `/v2/flat/{stationType}/{dataType}/{from}/{to}`, filtered by station code. */
export function seriesUrl(
  apiBase: string,
  stationType: string,
  dataType: string,
  stations: string[],
  from: Date,
  to: Date,
): string {
  const base = apiBase.replace(/\/$/, '')
  const where = `scode.in.(${stations.map((code) => `"${code.replace(/["\\,]/g, '')}"`).join(',')})`
  const query = `where=${encodeURIComponent(where).replace(/%28/g, '(').replace(/%29/g, ')').replace(/%2C/g, ',')}&select=scode,sname,mvalue,mvalidtime,mperiod,tunit&limit=-1&timezone=UTC`
  const path = [stationType, dataType, from.toISOString(), to.toISOString()]
    .map(encodeURIComponent)
    .join('/')
  return `${base}/v2/flat/${path}?${query}`
}

function bucketStart(
  t: number,
  aggregation: Exclude<Aggregation, 'none'>,
): number {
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
  return String(value)
    .replace(' ', 'T')
    .replace(/([+-]\d{2})(\d{2})$/, '$1:$2')
    .replace(/\+00:00$/, 'Z')
}

function grouped(
  points: Point[],
  aggregation: Aggregation,
  statistic: Statistic,
): Point[] {
  if (aggregation === 'none') return points
  const buckets = new Map<number, number[]>()
  for (const point of points) {
    const key = bucketStart(point.t, aggregation)
    buckets.set(key, [...(buckets.get(key) ?? []), point.value])
  }
  return [...buckets].map(([t, values]) => ({
    t,
    value: reduce(values, statistic),
  }))
}

interface Collected {
  name: string
  unit: string
  period: number | undefined
  points: Point[]
}

function collect(rows: Measurement[]): Map<string, Collected> {
  const byStation = new Map<string, Collected>()
  for (const row of rows) {
    const t = Date.parse(instant(row.mvalidtime))
    if (
      !Number.isFinite(t) ||
      typeof row.mvalue !== 'number' ||
      !Number.isFinite(row.mvalue)
    )
      continue
    const entry = byStation.get(row.scode) ?? {
      name: row.sname || row.scode,
      unit: row.tunit ?? '',
      period: row.mperiod,
      points: [],
    }
    entry.points.push({ t, value: row.mvalue })
    byStation.set(row.scode, entry)
  }
  return byStation
}

/**
 * The lines of one request's answer, one for each of the selected stations that has values, in the order
 * the selections give them. Grouped values are a step apart as the group is long.
 */
export function toLines(
  rows: Measurement[],
  group: Group,
  selections: Selection[],
  aggregation: Aggregation,
  statistic: Statistic,
): Line[] {
  const byStation = collect(rows)
  return selections
    .filter(
      (selection) =>
        selection.stationType === group.stationType &&
        selection.dataType === group.dataType,
    )
    .flatMap((selection): Line[] => {
      const found = byStation.get(selection.station)
      if (!found || found.points.length === 0) return []
      const points = found.points.slice().sort((a, b) => a.t - b.t)
      const raw = selection.period ?? found.period ?? defaultPeriod
      return [
        {
          key: `${group.stationType}/${group.dataType}/${selection.station}`,
          kind: 'number',
          label: group.dataType,
          detail: found.name,
          code: selection.station,
          unit: found.unit,
          period:
            aggregation === 'none'
              ? raw
              : Math.max(raw, bucketSeconds[aggregation]),
          points: grouped(points, aggregation, statistic),
        },
      ]
    })
}

export interface Station {
  scode: string
  sname: string
}

/** Active stations of a type for the option form's picker, optionally those whose name matches `text` (case-insensitive regular expression with the text escaped). */
export function stationsUrl(
  apiBase: string,
  stationType: string,
  text = '',
  limit = 20,
): string {
  const filters = ['sactive.eq.true']
  const needle = text
    .trim()
    .replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
    .replace(/[",]/g, '')
  if (needle) filters.push(`sname.ire.${needle}`)
  const where = encodeURIComponent(filters.join(','))
    .replace(/%2C/g, ',')
    .replace(/%28/g, '(')
    .replace(/%29/g, ')')
  const count = Math.max(1, Math.min(Math.trunc(limit) || 20, 200))
  return `${apiBase.replace(/\/$/, '')}/v2/flat/${encodeURIComponent(stationType)}?select=scode,sname&where=${where}&distinct=true&limit=${count}`
}

/** The stations of a `stationsUrl` answer; anything that is not a station is left out, bad input gives none. */
export function parseStations(body: unknown): Station[] {
  const data =
    typeof body === 'object' && body !== null
      ? (body as { data?: unknown }).data
      : undefined
  if (!Array.isArray(data)) return []
  const seen = new Set<string>()
  const out: Station[] = []
  for (const row of data) {
    if (typeof row !== 'object' || row === null) continue
    const { scode, sname } = row as Record<string, unknown>
    if (
      (typeof scode !== 'string' && typeof scode !== 'number') ||
      seen.has(String(scode))
    )
      continue
    seen.add(String(scode))
    out.push({
      scode: String(scode),
      sname: typeof sname === 'string' && sname ? sname : String(scode),
    })
  }
  return out
}
