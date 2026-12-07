import { licenseStateOf, type Provider } from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'

/** What a provider's licence says in a table: its identifier, "given with access" for a closed one, or "No licence". */
export function useLicenseText() {
  const { t } = useMessages()
  return (provider: Pick<Provider, 'license' | 'closed'>) => {
    const state = licenseStateOf(provider)
    if (state === 'given') return provider.license ?? ''
    return state === 'with-access'
      ? t('discovery.collection.table.licenseGivenWithAccess')
      : t('discovery.collection.table.noLicense')
  }
}
