import { useMessages } from '@opendatahub/i18n/vue'
import type { MessageKey } from '@opendatahub/i18n'
import { detailOf, titleOf } from '../dashboard/labels.ts'
import type {
  PlacedWidget,
  WidgetCategory,
  WidgetManifest,
} from '../dashboard/types.ts'

/** The message name of each widget; a widget the console has no translation for shows the catalogue's English. */
const messageId: Record<string, string> = {
  'console.tokens': 'tokens',
  'console.changelog': 'changelog',
  'odh-map-view': 'map',
  'odh-timeseries-chart': 'chart',
  'console.section-title': 'sectionTitle',
  'console.text': 'text',
  'console.link': 'link',
  'console.sample.requests': 'sampleRequests',
  'console.sample.rate-limit': 'sampleRateLimit',
  'console.sample.success': 'sampleSuccess',
  'console.sample.datasets-count': 'sampleDatasetsCount',
  'console.sample.requests-per-day': 'sampleRequestsPerDay',
  'console.sample.datasets': 'sampleDatasets',
  'console.sample.new-datasets': 'sampleNewDatasets',
  store: 'store',
}

export function useManifestText() {
  const { t, has } = useMessages()
  const lookup = (id: string, part: 'title' | 'description') => {
    const name = messageId[id]
    const key = `dashboard.widgets.${name}.${part}`
    return name && has(key) ? t(key as MessageKey) : undefined
  }
  const label = (
    manifest: WidgetManifest,
    widget: Pick<PlacedWidget, 'type' | 'options'>,
  ) => {
    const title =
      titleOf(widget.type, widget.options) ||
      (lookup(manifest.id, 'title') ?? manifest.title)
    const detail =
      manifest.frame === 'plain' ? detailOf(widget.type, widget.options) : ''
    return detail ? `${title}: ${detail}` : title
  }
  return {
    title: (manifest: WidgetManifest) =>
      lookup(manifest.id, 'title') ?? manifest.title,
    description: (manifest: WidgetManifest) =>
      lookup(manifest.id, 'description') ?? manifest.description,
    /** The name of a placed widget: the title its owner gave it, else the widget's, and for a layout widget the words that tell it from the others. */
    label,
    /** What the add panel and its notices call a widget: the title the person gave it, else `label`. */
    named: (
      manifest: WidgetManifest,
      widget: Pick<PlacedWidget, 'type' | 'options'>,
    ) => {
      const given = widget.options.title
      return typeof given === 'string' && given.trim()
        ? given.trim()
        : label(manifest, widget)
    },
    category: (category: WidgetCategory) =>
      t(`dashboard.categories.${category}` as MessageKey),
  }
}
