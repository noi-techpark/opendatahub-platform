import type { WidgetSchema } from '@odh/widgets/core'
import catalogue from './catalogue.generated.json'
import type { Hints } from './layout.ts'
import type {
  ConsoleManifest,
  LayoutContext,
  Holder,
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
    id: 'console.tools',
    title: 'My tools',
    description: 'Links to the tools you may open.',
    category: 'account',
    defaultSize: { w: 8, h: 3 },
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
    id: 'console.access',
    title: 'Your access',
    description: 'The APIs you hold a role in, and a way to see the roles.',
    category: 'account',
    defaultSize: { w: 4, h: 3 },
    minSize: { w: 3, h: 2 },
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
  url: string
  integrity: string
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
  return id === 'maps' || id === 'charts' || id === 'shortcuts' ? id : 'account'
}

/** What the console knows about the curated widgets on a narrow grid; the catalogue carries sizes for the wide one only. */
const narrowOf: Record<string, WebcomponentManifest['narrow']> = {
  'odh-databrowser-links': { xs: { w: 2 } },
  'odh-timeseries-chart': { xs: { w: 2 } },
  'odh-map-view': { xs: { w: 2 } },
}

export function webcomponentManifests(
  entries: CatalogueEntry[],
): WebcomponentManifest[] {
  return entries.map((entry) => ({
    ...entry,
    source: 'webcomponent',
    id: entry.tag,
    category: categoryOf(entry.category),
    ...(narrowOf[entry.tag] ? { narrow: narrowOf[entry.tag] } : {}),
  }))
}

export const manifests: WidgetManifest[] = [
  ...webcomponentManifests(
    (catalogue as unknown as { widgets: CatalogueEntry[] }).widgets,
  ),
  ...consoleManifests,
]

export const manifestById = (id: string): WidgetManifest | undefined =>
  manifests.find((manifest) => manifest.id === id)

export const hasAccess = (manifest: WidgetManifest, person: Holder): boolean =>
  !manifest.requiredRole || person.roles.has(manifest.requiredRole)

/** What the catalogue offers: not hidden, and not behind a role the person lacks. */
export const offeredTo = (
  person: Holder,
  list: WidgetManifest[] = manifests,
): WidgetManifest[] =>
  list.filter((manifest) => !manifest.hidden && hasAccess(manifest, person))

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

export const hasOptions = (manifest: WidgetManifest): boolean =>
  Object.values(manifest.options.properties).some((child) => !child['x-hidden'])
