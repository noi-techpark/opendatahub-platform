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

/**
 * What already works on top: the changelog and the tokens, with two figures under them; then the
 * usage, the datasets the person depends on, and what is new.
 */
function entriesOf(content: DefaultsContent): Entry[] {
  return [
    {
      id: 'w-changelog',
      type: 'console.changelog',
      size: { w: 7, h: 4 },
      options: { limit: '3' },
    },
    widget('w-tokens', 'console.tokens', { w: 5, h: 4 }),
    widget('w-requests', 'console.sample.requests', { w: 6, h: 2 }),
    widget('w-datasets-count', 'console.sample.datasets-count', { w: 6, h: 2 }),
    heading('w-usage', content.usage),
    widget('w-rate-limit', 'console.sample.rate-limit', { w: 6, h: 2 }),
    widget('w-success', 'console.sample.success', { w: 6, h: 2 }),
    widget('w-requests-per-day', 'console.sample.requests-per-day', {
      w: 12,
      h: 4,
    }),
    heading('w-datasets', content.datasets),
    widget('w-datasets-list', 'console.sample.datasets', { w: 12, h: 6 }),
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
