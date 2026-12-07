import {
  categoryValues,
  collectionAccessValues,
  collectionLifecycleValues,
  healthValues,
  lifecycleValues,
  natureValues,
  standardNameValues,
} from '@opendatahub/api'
import { noLicense } from '@opendatahub/catalog-ui'
import type {
  Category,
  CollectionAccess,
  CollectionLifecycle,
  Health,
  Lifecycle,
  Nature,
  StandardName,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'

function known<T extends string>(
  values: readonly T[],
  value: string,
): value is T {
  return (values as readonly string[]).includes(value)
}

/** The words for the catalog's enumerations; a value the app does not know yet is shown as it is. */
export function useLabels() {
  const { t } = useMessages()
  return {
    category: (value: Category | string) =>
      known(categoryValues, value) ? t(`discovery.categories.${value}`) : value,
    standard: (value: StandardName | string) =>
      known(standardNameValues, value)
        ? t(`discovery.standards.${value}`)
        : value,
    nature: (value: Nature | string) =>
      known(natureValues, value) ? t(`discovery.natures.${value}`) : value,
    lifecycle: (value: Lifecycle | CollectionLifecycle | string) =>
      known(lifecycleValues, value) || known(collectionLifecycleValues, value)
        ? t(`discovery.lifecycles.${value}`)
        : value,
    access: (value: CollectionAccess | string) =>
      known(collectionAccessValues, value)
        ? t(`discovery.access.${value}`)
        : value,
    health: (value: Health | string) =>
      known(healthValues, value) ? t(`discovery.healths.${value}`) : value,
    license: (value: string) =>
      value === noLicense ? t('discovery.collection.table.noLicense') : value,
  }
}
