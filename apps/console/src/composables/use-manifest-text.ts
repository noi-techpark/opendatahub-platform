import { useMessages } from '@opendatahub/i18n/vue'
import type { MessageKey } from '@opendatahub/i18n'
import type { WidgetCategory, WidgetManifest } from '../dashboard/types.ts'

/** The message name of each widget; a widget the console has no translation for shows the catalogue's English. */
const messageId: Record<string, string> = {
  'console.tools': 'tools',
  'console.access': 'access',
  'console.tokens': 'tokens',
  'odh-map-view': 'map',
  'odh-timeseries-chart': 'chart',
  'odh-databrowser-links': 'links',
}

export function useManifestText() {
  const { t, has } = useMessages()
  const lookup = (id: string, part: 'title' | 'description') => {
    const name = messageId[id]
    const key = `dashboard.widgets.${name}.${part}`
    return name && has(key) ? t(key as MessageKey) : undefined
  }
  return {
    title: (manifest: WidgetManifest) =>
      lookup(manifest.id, 'title') ?? manifest.title,
    description: (manifest: WidgetManifest) =>
      lookup(manifest.id, 'description') ?? manifest.description,
    category: (category: WidgetCategory) =>
      t(`dashboard.categories.${category}` as MessageKey),
  }
}
