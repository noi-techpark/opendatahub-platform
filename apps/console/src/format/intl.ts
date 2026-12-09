/** Numbers and dates in a language: the grouping, symbols and order are the language's, never written into a message. */

export const formatCount = (lang: string, value: number): string =>
  new Intl.NumberFormat(lang).format(value)

/** `184K` in English; a language that does not abbreviate thousands writes them whole. */
export const formatCompact = (lang: string, value: number): string =>
  new Intl.NumberFormat(lang, {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)

/** `fraction` is 0.62 for 62 percent. */
export const formatPercent = (lang: string, fraction: number): string =>
  new Intl.NumberFormat(lang, {
    style: 'percent',
    maximumFractionDigits: 1,
  }).format(fraction)

export type AgoUnit = 'minute' | 'day'

/** `1 min. ago`, `yesterday`: a negative `value` is in the past. */
export const formatAgo = (lang: string, value: number, unit: AgoUnit): string =>
  new Intl.RelativeTimeFormat(lang, { numeric: 'auto', style: 'short' }).format(
    value,
    unit,
  )

export const formatDay = (lang: string, ms: number): string =>
  new Intl.DateTimeFormat(lang, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(ms)

export const formatWeekday = (lang: string, ms: number): string =>
  new Intl.DateTimeFormat(lang, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(ms)

export const formatLongDate = (lang: string, ms: number): string =>
  new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(
    ms,
  )

export const formatTime = (lang: string, ms: number): string =>
  new Intl.DateTimeFormat(lang, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'UTC',
  }).format(ms)
