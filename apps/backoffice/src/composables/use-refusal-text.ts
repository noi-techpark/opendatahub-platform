import type { ProfileRefusal } from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'

/** What the profile allowlist refuses, as the provider editor words it. */
export function useRefusalText() {
  const { t } = useMessages()
  const area = 'backoffice.catalog.providers.refusal'
  return (refusal: ProfileRefusal) => {
    if (refusal.kind === 'comment') return t(`${area}.comment`)
    if (refusal.kind === 'doctype') return t(`${area}.doctype`)
    if (refusal.kind === 'unterminated') return t(`${area}.unterminated`)
    if (refusal.kind === 'tag') return t(`${area}.tag`, { tag: refusal.tag })
    return t(`${area}.attribute`, {
      tag: refusal.tag,
      attribute: refusal.attribute,
    })
  }
}
