import { useMessages } from '@opendatahub/i18n/vue'
import type { MessageKey } from '@opendatahub/i18n'
import { detailOf } from '../dashboard/labels.ts'
import type {
  PlacedWidget,
  WidgetCategory,
  WidgetManifest,
} from '../dashboard/types.ts'

/** The message name of each widget; a widget the console has no translation for shows the catalogue's English. */
const messageId: Record<string, string> = {
  'console.tools': 'tools',
  'console.access': 'access',
  'console.tokens': 'tokens',
  'odh-map-view': 'map',
  'odh-timeseries-chart': 'chart',
  'console.section-title': 'sectionTitle',
  'console.text': 'text',
  'console.databrowser-link': 'link',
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
    /** The name of a placed widget: its title, and for a layout widget the words that tell it from the others. */
    label: (
      manifest: WidgetManifest,
      widget: Pick<PlacedWidget, 'type' | 'options'>,
    ) => {
      const title = lookup(manifest.id, 'title') ?? manifest.title
      const detail =
        manifest.frame === 'plain' ? detailOf(widget.type, widget.options) : ''
      return detail ? `${title}: ${detail}` : title
    },
    category: (category: WidgetCategory) =>
      t(`dashboard.categories.${category}` as MessageKey),
  }
}
