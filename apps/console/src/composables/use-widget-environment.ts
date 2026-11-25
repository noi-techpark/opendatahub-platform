import type { Options } from '@odh/widgets/core'
import { resolveLanguage } from '@odh/widgets/core'
import { useLocale } from '@opendatahub/i18n/vue'
import { useAccess, useApps } from '@opendatahub/identity/vue'
import { computed } from 'vue'
import { useAppContext } from '../context.ts'
import { holderOf } from '../dashboard/roles.ts'
import type { ToolOrigins } from '../dashboard/pin.ts'

const originOf = (url: string | undefined, fallback: string): string => {
  try {
    return url ? new URL(url).origin : fallback
  } catch {
    return fallback
  }
}

/**
 * What the dashboard knows about where it runs: the roles of the person, the addresses of the
 * tools, and the options only an embedder may set (the API addresses and the map style), which
 * never come from a document or a link.
 */
export function useWidgetEnvironment() {
  const { config } = useAppContext()
  const apps = useApps()
  const access = useAccess()
  const locale = useLocale()

  const holder = computed(() => holderOf(access.data.value ?? []))

  const toolOrigins = computed<ToolOrigins>(() => {
    const list = apps.data.value ?? []
    const urlOf = (id: string) => list.find((app) => app.id === id)?.url
    return {
      databrowser: originOf(
        urlOf('databrowser'),
        'https://databrowser.opendatahub.com',
      ),
      analytics: originOf(
        urlOf('analytics'),
        'https://analytics.opendatahub.com',
      ),
      catalog: originOf(config.appUrls.discovery, config.appUrls.discovery),
    }
  })

  function embedderOptions(type: string): Options {
    if (type === 'odh-map-view') {
      return {
        apiBase: `${config.catalogApiUrl.replace(/\/$/, '')}/v1`,
        ...(config.mapStyleUrl ? { styleUrl: config.mapStyleUrl } : {}),
      }
    }
    if (type === 'odh-databrowser-links') {
      return { baseUrl: toolOrigins.value.databrowser }
    }
    return {}
  }

  return {
    holder,
    accessReady: access.ready,
    toolOrigins,
    embedderOptions,
    lang: computed(() => resolveLanguage(locale.current.value)),
    catalogApiUrl: config.catalogApiUrl,
  }
}

export type WidgetEnvironment = ReturnType<typeof useWidgetEnvironment>
