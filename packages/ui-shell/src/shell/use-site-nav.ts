import type { NavItem } from 'opendatahub-vue-design'
import type { AppConfig } from '@opendatahub/config'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'

const aboutHref = 'https://opendatahub.com'

/**
 * The header navigation every app shares: the catalog, the organisation's site and the API
 * documentation. The app that is the catalog passes its own router target for Datasets; the others
 * leave it, and Datasets leads to discovery.
 */
export function useSiteNav(
  config: Pick<AppConfig, 'appUrls' | 'docsUrl'>,
  datasets?: MaybeRefOrGetter<Pick<NavItem, 'to' | 'current'>>,
) {
  const { t } = useMessages()
  return computed<NavItem[]>(() => {
    const own = toValue(datasets)
    return [
      {
        label: t('shell.nav.datasets'),
        ...(own ?? { href: config.appUrls.discovery }),
      },
      { label: t('shell.nav.about'), href: aboutHref },
      { label: t('shell.nav.apiDocs'), href: config.docsUrl },
    ]
  })
}
