import { useLocale } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useRunFormat } from '../use-run-format.ts'
import { clockText } from '../engine.ts'

/** Counts, waits and moments of the queues, in the language of the page; times in UTC. */
export function useQueueFormat() {
  const { number, dateTime, duration } = useRunFormat()
  const { current } = useLocale()
  const clocks = computed(
    () =>
      new Intl.DateTimeFormat(
        current.value === 'en' ? 'en-GB' : current.value,
        {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          timeZone: 'UTC',
          timeZoneName: 'short',
        },
      ),
  )

  // Under a minute a tenth of a second still tells two averages apart; above it the clock reads better.
  function seconds(value: number | undefined) {
    if (value === undefined) return ''
    return value < 60 ? duration(value * 1000) : clockText(value)
  }

  /** The time of day to the second, for a read that repeats every few seconds. */
  function clock(value: string) {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? value : clocks.value.format(date)
  }

  return { number, dateTime, clock, seconds, age: clockText }
}
