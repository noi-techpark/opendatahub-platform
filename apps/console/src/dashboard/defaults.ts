import { flow, refreshDerived, withCells } from './layout.ts'
import { hintsOf, manifestById } from './manifests.ts'
import { storedOptions } from './options.ts'
import { starterOptions } from './starters.ts'
import type { PlacedWidget, Size } from './types.ts'

interface Heading {
  title: string
  description: string
}

interface Link extends Heading {
  label: string
  url: string
}

/** The words and addresses of the standard dashboard: the person's language and this environment's addresses. */
export interface DefaultsContent {
  usage: Heading
  datasets: Heading
  discover: Heading
  docs: Link
  request: Link
}

interface Entry {
  id: string
  type: string
  /** Replaces the manifest's default size where the layout asks for another. */
  size?: Size
  options?: Record<string, unknown>
}

const heading = (id: string, { title, description }: Heading): Entry => ({
  id,
  type: 'console.section-title',
  options: { title, description },
})

const link = (id: string, content: Link): Entry => ({
  id,
  type: 'console.link',
  size: { w: 3, h: 3 },
  options: { ...content },
})

const widget = (id: string, type: string, size?: Size): Entry => ({
  id,
  type,
  size,
})

/** How the person uses the APIs, the datasets they depend on, and what is new, in that order. */
function entriesOf(content: DefaultsContent): Entry[] {
  return [
    heading('w-usage', content.usage),
    widget('w-requests', 'console.sample.requests'),
    widget('w-rate-limit', 'console.sample.rate-limit'),
    widget('w-success', 'console.sample.success'),
    widget('w-datasets-count', 'console.sample.datasets-count'),
    widget('w-requests-per-day', 'console.sample.requests-per-day'),
    widget('w-tokens', 'console.tokens', { w: 4, h: 4 }),
    heading('w-datasets', content.datasets),
    widget('w-datasets-list', 'console.sample.datasets'),
    widget('w-changelog', 'console.changelog', { w: 5, h: 6 }),
    heading('w-discover', content.discover),
    widget('w-new-datasets', 'console.sample.new-datasets'),
    link('w-docs', content.docs),
    link('w-request', content.request),
  ]
}

/** The dashboard of a person who never saved one. */
export function defaultWidgets(content: DefaultsContent): PlacedWidget[] {
  const entries = entriesOf(content)
  const sizes = Object.fromEntries(
    entries.map((entry) => [
      entry.id,
      entry.size ?? manifestById(entry.type)!.defaultSize,
    ]),
  )
  const placed = flow(
    entries.map((entry) => entry.id),
    sizes,
    12,
  )
  const widgets: PlacedWidget[] = entries.map((entry) => {
    const manifest = manifestById(entry.type)!
    return {
      id: entry.id,
      type: entry.type,
      options: storedOptions(
        manifest,
        entry.options ?? starterOptions(manifest),
      ).options,
      layout: {
        lg: placed[entry.id]!,
        md: placed[entry.id]!,
        xs: placed[entry.id]!,
      },
    }
  })
  const placedWidgets = withCells(widgets, 'lg', placed)
  return refreshDerived(placedWidgets, [], hintsOf(placedWidgets))
}
