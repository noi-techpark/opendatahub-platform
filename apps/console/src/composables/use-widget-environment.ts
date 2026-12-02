import { resolveLanguage } from '@opendatahub/widgets/core'
import { useLocale } from '@opendatahub/i18n/vue'
import { useAccess } from '@opendatahub/identity/vue'
import { computed } from 'vue'
import { useAppContext } from '../context.ts'
import { holderOf } from '../dashboard/roles.ts'
import type { ToolOrigins } from '../dashboard/pin.ts'

/**
 * What the dashboard knows about where it runs: the roles of the person, the addresses of the
 * tools and the language.
 */
export function useWidgetEnvironment() {
  const { config } = useAppContext()
  const access = useAccess()
  const locale = useLocale()

  const holder = computed(() => holderOf(access.data.value ?? []))

  // From the runtime configuration of the environment, known before anyone signs in; a tool the
  // environment does not name is unknown, never guessed.
  const toolOrigins: ToolOrigins = {
    databrowser: config.databrowserUrl,
    analytics: config.analyticsUrl,
    catalog: config.appUrls.discovery,
  }

  return {
    holder,
    accessReady: access.ready,
    toolOrigins,
    lang: computed(() => resolveLanguage(locale.current.value)),
    catalogApiUrl: config.catalogApiUrl,
  }
}

export type WidgetEnvironment = ReturnType<typeof useWidgetEnvironment>
