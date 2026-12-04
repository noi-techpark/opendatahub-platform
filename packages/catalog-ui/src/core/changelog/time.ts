import { formatDateTime, intlLocales } from '../format.ts'
import type { Language } from '../types.ts'

/**
 * A changelog time as the reader reads it: the date, or the date and time, in the reader's time zone
 * (`timeZone` undefined), with the UTC time for the tooltip. `timeZone` is set by tests only.
 */
export interface ShownTime {
  /** The `datetime` of a `<time>` element: the instant as the catalog sent it. */
  iso: string
  text: string
  utc: string
}

function parse(value: string | undefined) {
  if (!value) return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date
}

export function localDate(
  value: string | undefined,
  lang: Language,
  timeZone?: string,
): ShownTime | undefined {
  const date = parse(value)
  if (!date) return undefined
  const text = new Intl.DateTimeFormat(intlLocales[lang], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone,
  }).format(date)
  return { iso: value!, text, utc: formatDateTime(value, lang) }
}

export function localDateTime(
  value: string | undefined,
  lang: Language,
  timeZone?: string,
): ShownTime | undefined {
  const date = parse(value)
  if (!date) return undefined
  const text = new Intl.DateTimeFormat(intlLocales[lang], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(date)
  return { iso: value!, text, utc: formatDateTime(value, lang) }
}

export interface MonthGroup<T> {
  /** `2026-12`, in the reader's time zone. */
  key: string
  label: string
  entries: T[]
}

/**
 * Entries under the month they were published in, as the reader's calendar has it, keeping their
 * order: the list arrives newest first, so the months do too.
 */
export function groupByMonth<T extends { publishedAt?: string }>(
  entries: readonly T[],
  lang: Language,
  timeZone?: string,
): MonthGroup<T>[] {
  const keyFormat = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    timeZone,
  })
  const labelFormat = new Intl.DateTimeFormat(intlLocales[lang], {
    month: 'long',
    year: 'numeric',
    timeZone,
  })
  const groups: MonthGroup<T>[] = []
  for (const entry of entries) {
    const date = parse(entry.publishedAt) ?? new Date(0)
    const key = keyFormat.format(date)
    const last = groups.at(-1)
    if (last?.key === key) last.entries.push(entry)
    else groups.push({ key, label: labelFormat.format(date), entries: [entry] })
  }
  return groups
}
