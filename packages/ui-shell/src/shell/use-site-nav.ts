import type { NavItem } from 'opendatahub-vue-design'
import type { AppConfig } from '@opendatahub/config'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'

/**
 * The header navigation every app shares: the catalog, the organisation's site and the API
 * documentation. The app that is the catalog passes its own router target for Collections; the others
 * leave it, and Collections leads to discovery.
 */
export function useSiteNav(
  config: Pick<AppConfig, 'appUrls' | 'docsUrl'>,
  collections?: MaybeRefOrGetter<Pick<NavItem, 'to' | 'current'>>,
) {
  const { t } = useMessages()
  return computed<NavItem[]>(() => {
    const own = toValue(collections)
    return [
      {
        label: t('shell.nav.collections'),
        ...(own ?? { href: config.appUrls.discovery }),
      },
      { label: t('shell.nav.about'), href: config.appUrls.website },
      { label: t('shell.nav.apiDocs'), href: config.docsUrl },
    ]
  })
}
