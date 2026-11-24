import { useLocale } from '@opendatahub/i18n/vue'
import { computed } from 'vue'

/** Formats an ISO timestamp as a date in the language shown. */
export function useDateFormat() {
  const locale = useLocale()
  const format = computed(
    () =>
      new Intl.DateTimeFormat(locale.current.value, { dateStyle: 'medium' }),
  )
  return (iso: string): string => format.value.format(new Date(iso))
}
