import { licenseStateOf, type DatasetProvider } from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'

/** What an entry's licence says in a table: its identifier, "given with access" for a closed one, or "No licence". */
export function useLicenseText() {
  const { t } = useMessages()
  return (entry: Pick<DatasetProvider, 'license' | 'closed'>) => {
    const state = licenseStateOf(entry)
    if (state === 'given') return entry.license ?? ''
    return state === 'with-access'
      ? t('discovery.collection.table.licenseGivenWithAccess')
      : t('discovery.collection.table.noLicense')
  }
}
