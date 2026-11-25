import { useLocale } from '@opendatahub/i18n/vue'

const dateTime = {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
  timeZoneName: 'short',
} as const

/** A moment as a date and time in UTC, in the language of the page. */
export function formatWhen(value: string | undefined, locale: string) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(locale, dateTime).format(date)
}

/** "in 5 min." or "2 h ago": how far a moment is from now, in the language of the page. */
export function relativeTime(
  value: string | undefined,
  locale: string,
  now = Date.now(),
) {
  if (!value) return ''
  const at = Date.parse(value)
  if (Number.isNaN(at)) return ''
  const seconds = Math.round((at - now) / 1000)
  const abs = Math.abs(seconds)
  const format = new Intl.RelativeTimeFormat(locale, {
    numeric: 'auto',
    style: 'short',
  })
  if (abs < 45) return format.format(0, 'second')
  const sign = seconds > 0 ? 1 : -1
  if (abs < 3_600) return format.format(sign * Math.round(abs / 60), 'minute')
  if (abs < 86_400) return format.format(sign * Math.round(abs / 3_600), 'hour')
  return format.format(sign * Math.round(abs / 86_400), 'day')
}

export function useTimes() {
  const { current } = useLocale()
  return {
    when: (value?: string) => formatWhen(value, current.value),
    relative: (value?: string) => relativeTime(value, current.value),
  }
}
