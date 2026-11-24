import { useLocale } from '@opendatahub/i18n/vue'
import { computed } from 'vue'

const units = ['B', 'kB', 'MB', 'GB', 'TB']

// Numbers, sizes and times in the language the person reads the page in. Times stay in UTC, the
// zone the engine records them in.
export function useRunFormat() {
  const { current } = useLocale()
  const tag = computed(() => (current.value === 'en' ? 'en-GB' : current.value))
  const numbers = computed(() => new Intl.NumberFormat(tag.value))
  const dateTimes = computed(
    () =>
      new Intl.DateTimeFormat(tag.value, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'UTC',
        timeZoneName: 'short',
      }),
  )

  function number(value: number | undefined) {
    return value === undefined ? '' : numbers.value.format(value)
  }

  function dateTime(value: string | undefined) {
    if (!value) return ''
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? value : dateTimes.value.format(date)
  }

  function bytes(value: number | undefined) {
    if (value === undefined) return ''
    let size = value
    let unit = 0
    while (size >= 1000 && unit < units.length - 1) {
      size /= 1000
      unit++
    }
    const digits = unit === 0 || size >= 100 ? 0 : 1
    const text = new Intl.NumberFormat(tag.value, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(size)
    return `${text} ${units[unit]}`
  }

  function duration(milliseconds: number) {
    if (milliseconds < 1000) return `${number(milliseconds)} ms`
    const seconds = new Intl.NumberFormat(tag.value, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }).format(milliseconds / 1000)
    return `${seconds} s`
  }

  return { number, dateTime, bytes, duration }
}
