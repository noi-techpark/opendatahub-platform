import { useLocale } from '@opendatahub/i18n/vue'
import { computed } from 'vue'

const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 60 * 60 * 1000],
  ['month', 30 * 24 * 60 * 60 * 1000],
  ['day', 24 * 60 * 60 * 1000],
  ['hour', 60 * 60 * 1000],
  ['minute', 60 * 1000],
]

/** "2 minutes ago", "yesterday": a past time in the language shown. */
export function useRelativeTime() {
  const locale = useLocale()
  const format = computed(
    () =>
      new Intl.RelativeTimeFormat(locale.current.value, { numeric: 'auto' }),
  )
  return (iso: string, now = new Date()): string => {
    const elapsed = new Date(iso).getTime() - now.getTime()
    const [unit, size] =
      units.find(([, size]) => Math.abs(elapsed) >= size) ?? units.at(-1)!
    return format.value.format(Math.round(elapsed / size), unit)
  }
}
