import { nativeSchemas } from '@opendatahub/widgets/core'
import type { WidgetSchema } from '@opendatahub/widgets/core'
import type { AppConfig } from '@opendatahub/config'
import catalogue from './catalogue.generated.json'
import type { Hints } from './layout.ts'
import { storeOptions } from './store-options.ts'
import { categories } from './types.ts'
import type {
  ConsoleManifest,
  LayoutContext,
  Holder,
  Size,
  StoreManifest,
  WebcomponentManifest,
  WidgetCategory,
  WidgetManifest,
} from './types.ts'

const noOptions: WidgetSchema = { type: 'object', properties: {} }

/** Grid rows that hold `rows` stacked tool cards under the frame's header, at 72 px a row and 16 px between rows. */
const cellsFor = (rows: number) =>
  Math.max(3, Math.ceil((36 + 24 + rows * 162 + 16) / 88))

/** Widgets the console draws itself: they need the session or the console's own data, so they are Vue components. */
export const consoleManifests: ConsoleManifest[] = [
  {
    source: 'console',
    id: 'console.section-title',
    title: 'Section title',
    description:
      'A heading, with an optional line under it, to name a part of the dashboard.',
    category: 'layout',
    frame: 'plain',
    defaultSize: { w: 12, h: 1 },
    minSize: { w: 2, h: 1 },
    maxSize: { w: 12, h: 2 },
    narrow: { xs: { w: 2 } },
    options: nativeSchemas['console.section-title']!,
  },
  {
    source: 'console',
    id: 'console.text',
    title: 'Text',
    description: 'A short paragraph of plain text.',
    category: 'layout',
    frame: 'plain',
    defaultSize: { w: 6, h: 2 },
    minSize: { w: 2, h: 1 },
    maxSize: { w: 12, h: 6 },
    narrow: { xs: { w: 2 } },
    options: nativeSchemas['console.text']!,
  },
  {
    source: 'console',
    id: 'console.link',
    title: 'Link',
    description:
      'A title, an optional description and one button that opens any address.',
    category: 'shortcuts',
    // Draws its own tile, centred: the title is part of it, so the frame adds no title bar.
    frame: 'plain',
    defaultSize: { w: 4, h: 2 },
    minSize: { w: 2, h: 2 },
    maxSize: { w: 12, h: 3 },
    options: nativeSchemas['console.link']!,
  },
  {
    source: 'console',
    id: 'console.tools',
    title: 'My tools',
    description: 'Links to the tools you may open.',
    category: 'account',
    defaultSize: { w: 8, h: 3 },
    // Two cards fit a row of the wide grid, so the frame is as tall as its rows of cards.
    defaultSizeFor: ({ tools }) => ({
      w: 8,
      h: cellsFor(Math.ceil(tools / 2)),
    }),
    minSize: { w: 4, h: 3 },
    // Its cards stack where the grid is narrow, so the frame is as tall as they are.
    narrowFor: ({ tools }) => ({
      md: { h: cellsFor(Math.ceil(tools / 2)) },
      xs: { h: cellsFor(tools) },
    }),
    options: noOptions,
  },
  {
    source: 'console',
    id: 'console.tokens',
    title: 'Tokens',
    description: 'Your API tokens and when they expire.',
    category: 'account',
    defaultSize: { w: 4, h: 3 },
    minSize: { w: 3, h: 3 },
    options: noOptions,
  },
]

interface CatalogueEntry {
  tag: string
  version: string
  url?: string
  integrity?: string
  store?: boolean
  title: string
  description: string
  category: string
  defaultSize: WebcomponentManifest['defaultSize']
  minSize: WebcomponentManifest['minSize']
  maxSize?: WebcomponentManifest['maxSize']
  requiredRole?: string
  hidden?: boolean
  options: WidgetSchema
}

const categoryOf = (name: string): WidgetCategory => {
  const id = name.toLowerCase()
  return categories.includes(id as WidgetCategory)
    ? (id as WidgetCategory)
    : 'account'
}

/** What the console knows about the curated widgets on a narrow grid; the catalogue carries sizes for the wide one only. */
const narrowOf: Record<string, WebcomponentManifest['narrow']> = {
  'odh-timeseries-chart': { xs: { w: 2 } },
  'odh-map-view': { xs: { w: 2 } },
}

export function webcomponentManifests(
  entries: CatalogueEntry[],
): WebcomponentManifest[] {
  return entries.map((entry) => ({
    ...entry,
    url: entry.url ?? '',
    integrity: entry.integrity ?? '',
    ...(entry.store ? { unavailable: true } : {}),
    source: 'webcomponent',
    id: entry.tag,
    category: categoryOf(entry.category),
    ...(narrowOf[entry.tag] ? { narrow: narrowOf[entry.tag] } : {}),
  }))
}

/** Every widget of the webcomponent store that is not curated; see `StoreManifest`. */
export const storeWidgetManifest: StoreManifest = {
  source: 'store',
  id: 'store',
  title: 'Widget from the webcomponent store',
  description:
    'A component of the webcomponent store, run in a sandboxed frame.',
  category: 'shortcuts',
  hidden: true,
  defaultSize: { w: 6, h: 4 },
  minSize: { w: 2, h: 2 },
  maxSize: { w: 12, h: 12 },
  narrow: { xs: { w: 2 } },
  options: noOptions,
  normaliseOptions: storeOptions,
  renderer: 'store-frame',
  risky: true,
}

export const manifests: WidgetManifest[] = [
  ...webcomponentManifests(
    (catalogue as unknown as { widgets: CatalogueEntry[] }).widgets,
  ),
  ...consoleManifests,
  storeWidgetManifest,
]

/** Where the environment keeps each widget of the webcomponent store. */
const storeLocations = (config: Pick<AppConfig, 'mapElement'>) => ({
  'odh-map-view': config.mapElement,
})

/**
 * Points the widgets of the webcomponent store at the files the environment names. One without a
 * file stays in the manifests, so a dashboard that holds it keeps its place and options, but is
 * not offered. Called once, before the dashboard is read.
 */
export function configureStoreWidgets(config: Pick<AppConfig, 'mapElement'>) {
  const locations: Record<
    string,
    { url: string; integrity: string } | undefined
  > = storeLocations(config)
  for (const manifest of manifests) {
    if (manifest.source !== 'webcomponent' || !manifest.store) continue
    const location = locations[manifest.tag]
    manifest.url = location?.url ?? ''
    manifest.integrity = location?.integrity ?? ''
    manifest.unavailable = !location
  }
}

export const manifestById = (id: string): WidgetManifest | undefined =>
  manifests.find((manifest) => manifest.id === id)

/** The size a new widget starts with: the manifest's, or what its content asks for. */
export function sizeFor(
  manifest: WidgetManifest,
  context: LayoutContext = { tools: 3 },
): Size {
  return manifest.source === 'console' && manifest.defaultSizeFor
    ? manifest.defaultSizeFor(context)
    : manifest.defaultSize
}

export const hasAccess = (manifest: WidgetManifest, person: Holder): boolean =>
  !manifest.requiredRole || person.roles.has(manifest.requiredRole)

/** What the catalogue offers: not hidden, and not behind a role the person lacks. */
export const offeredTo = (
  person: Holder,
  list: WidgetManifest[] = manifests,
): WidgetManifest[] =>
  list.filter(
    (manifest) =>
      !manifest.hidden &&
      !(manifest.source === 'webcomponent' && manifest.unavailable) &&
      hasAccess(manifest, person),
  )

/** The narrow-grid hints of the widgets on a dashboard, by widget id. */
export function hintsOf(
  widgets: { id: string; type: string }[],
  lookup: (id: string) => WidgetManifest | undefined = manifestById,
  context: LayoutContext = { tools: 3 },
): Hints {
  return Object.fromEntries(
    widgets.map(({ id, type }) => {
      const manifest = lookup(type)
      const narrow =
        (manifest?.source === 'console' && manifest.narrowFor?.(context)) ||
        manifest?.narrow
      return [
        id,
        { minW: manifest?.minSize.w ?? 1, md: narrow?.md, xs: narrow?.xs },
      ]
    }),
  )
}

export const isRisky = (widget: { type: string }): boolean =>
  !!manifestById(widget.type)?.risky

export const hasOptions = (manifest: WidgetManifest): boolean =>
  Object.values(manifest.options.properties).some(
    (child) => !child['x-hidden'] && !child['x-pinned'],
  )
