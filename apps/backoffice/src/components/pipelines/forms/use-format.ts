import { useLocale } from '@opendatahub/i18n/vue'
import { computed } from 'vue'

// Numbers, sizes and times in the language the person reads the page in.
export function useFormat() {
  const { current } = useLocale()
  const numbers = computed(() => new Intl.NumberFormat(current.value))
  const dateTimes = computed(
    () =>
      new Intl.DateTimeFormat(current.value, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'UTC',
        timeZoneName: 'short',
      }),
  )

  function number(value: number): string {
    return numbers.value.format(value)
  }

  function dateTime(value: string): string {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? value : dateTimes.value.format(date)
  }

  function bytes(value: number): string {
    const units = ['B', 'kB', 'MB', 'GB', 'TB']
    let size = value
    let unit = 0
    while (size >= 1000 && unit < units.length - 1) {
      size /= 1000
      unit += 1
    }
    const digits = unit === 0 || size >= 100 ? 0 : 1
    const text = new Intl.NumberFormat(current.value, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(size)
    return `${text} ${units[unit]}`
  }

  return { number, dateTime, bytes }
}
