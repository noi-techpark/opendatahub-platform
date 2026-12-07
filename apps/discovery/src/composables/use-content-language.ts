import {
  coverageYears,
  formatBytes,
  formatDate,
  formatDateRange,
  formatDateTime,
  formatNumber,
} from '@opendatahub/catalog-ui'
import type { DateRange, Temporal } from '@opendatahub/catalog-ui'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'

/** The language of the page, and the formats of dates, numbers and periods in it. */
export function useContentLanguage() {
  const { current: lang } = useLocale()
  const { t } = useMessages()

  function coverage(temporal: Temporal | undefined) {
    const { from, to } = coverageYears(temporal)
    if (from !== undefined && to !== undefined) {
      return t('discovery.collection.facts.range', { from, to })
    }
    if (from !== undefined)
      return t('discovery.collection.facts.since', { year: from })
    if (to !== undefined)
      return t('discovery.collection.facts.until', { year: to })
    return ''
  }

  return {
    lang,
    coverage,
    date: (value: string | undefined) => formatDate(value, lang.value),
    dateTime: (value: string | undefined) => formatDateTime(value, lang.value),
    dateRange: (range: DateRange) => formatDateRange(range, lang.value),
    number: (value: number | undefined) => formatNumber(value, lang.value),
    bytes: (value: number | undefined) => formatBytes(value, lang.value),
  }
}
