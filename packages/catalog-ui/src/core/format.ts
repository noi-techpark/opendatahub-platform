import type { DateRange, FactValue, Language, Temporal } from './types.ts'

export const intlLocales: Record<Language, string> = {
  en: 'en-GB',
  it: 'it-IT',
  de: 'de-DE',
}

export function formatDate(value: string | undefined, lang: Language = 'en') {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(intlLocales[lang], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

export function formatDateTime(
  value: string | undefined,
  lang: Language = 'en',
) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(intlLocales[lang], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
    timeZoneName: 'short',
  }).format(date)
}

export function formatNumber(value: number | undefined, lang: Language = 'en') {
  if (value === undefined) return ''
  return new Intl.NumberFormat(intlLocales[lang]).format(value)
}

export function formatBytes(value: number | undefined, lang: Language = 'en') {
  if (value === undefined) return ''
  const units = ['B', 'kB', 'MB', 'GB', 'TB']
  let size = value
  let unit = 0
  while (size >= 1000 && unit < units.length - 1) {
    size /= 1000
    unit++
  }
  const digits = unit === 0 || size >= 100 ? 0 : 1
  const shown = new Intl.NumberFormat(intlLocales[lang], {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(size)
  return `${shown} ${units[unit]}`
}

export function formatDuration(milliseconds: number) {
  if (milliseconds < 1000) return `${milliseconds} ms`
  return `${(milliseconds / 1000).toFixed(1)} s`
}

/** A measurement period in seconds as "30 s", "5 min", "1 min 30 s", "1 h 59 min 59 s"; the units read the same in every language of the catalog. */
export function formatPeriod(seconds: number) {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rest = Math.round(seconds % 60)
  return [
    hours ? `${hours} h` : '',
    minutes ? `${minutes} min` : '',
    rest || (!hours && !minutes) ? `${rest} s` : '',
  ]
    .filter(Boolean)
    .join(' ')
}

/** A date range as "from – to"; an open end is left to the caller to word. */
export function formatDateRange(range: DateRange, lang: Language = 'en') {
  const from = formatDate(range.from, lang)
  return range.to ? `${from} – ${formatDate(range.to, lang)}` : from
}

export function formatFactValue(
  value: FactValue,
  unit?: string,
  lang: Language = 'en',
) {
  if (typeof value === 'number') {
    const shown = formatNumber(value, lang)
    return unit && unit !== '1' ? `${shown} ${unit}` : shown
  }
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.join(', ')
  return formatDateRange(value, lang)
}

/** The calendar years a temporal coverage starts and ends in. */
export function coverageYears(temporal: Temporal | undefined) {
  const year = (value: string | undefined) => {
    const parsed = value ? new Date(value).getUTCFullYear() : NaN
    return Number.isNaN(parsed) ? undefined : parsed
  }
  return { from: year(temporal?.start), to: year(temporal?.end) }
}

export function shortHash(value: string | undefined, length = 12) {
  if (!value) return ''
  const hash = value.replace(/^sha256:/, '')
  return hash.length > length ? `${hash.slice(0, length)}…` : hash
}
