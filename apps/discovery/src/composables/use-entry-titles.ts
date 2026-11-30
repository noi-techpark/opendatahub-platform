import type { EntryTitles } from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'

/** What the maps call the routes and the stops of a transit preview, in the interface's language. */
export function useEntryTitles() {
  const { t } = useMessages()
  return computed<EntryTitles>(() => ({
    routes: t('discovery.map.entries.routes'),
    stops: t('discovery.map.entries.stops'),
  }))
}
