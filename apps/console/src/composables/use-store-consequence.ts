import { useMessages } from '@opendatahub/i18n/vue'
import type { StoreWidgets } from '@opendatahub/config'
import { computed } from 'vue'

/**
 * What a widget of the webcomponent store can do, in words: who made it (the store may not say),
 * and what it reaches. The reach differs where the widget runs in the console page itself.
 */
export function useStoreConsequence(
  publisher: () => string,
  settings: () => StoreWidgets | undefined,
) {
  const { t } = useMessages()
  const lead = computed(() =>
    publisher()
      ? t('dashboard.store.consent.madeBy', { publisher: publisher() })
      : t('dashboard.store.consent.madeByUnknown'),
  )
  const reach = computed(() =>
    settings()?.isolation === 'dom'
      ? t('dashboard.store.consent.reachDom')
      : t('dashboard.store.consent.reach'),
  )
  return { lead, reach, text: computed(() => `${lead.value} ${reach.value}`) }
}
