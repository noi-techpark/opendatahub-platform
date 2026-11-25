import type { WidgetSchema } from '@odh/widgets/core'
import catalogue from './catalogue.generated.json'
import type {
  ConsoleManifest,
  Holder,
  WebcomponentManifest,
  WidgetCategory,
  WidgetManifest,
} from './types.ts'

const noOptions: WidgetSchema = { type: 'object', properties: {} }

/** Widgets the console draws itself: they need the session or the console's own data, so they are Vue components. */
export const consoleManifests: ConsoleManifest[] = [
  {
    source: 'console',
    id: 'console.tools',
    title: 'My tools',
    description: 'Links to the tools you may open.',
    category: 'account',
    defaultSize: { w: 12, h: 3 },
    minSize: { w: 4, h: 3 },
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

export function webcomponentManifests(
  entries: CatalogueEntry[],
): WebcomponentManifest[] {
  return entries.map((entry) => ({
    ...entry,
    source: 'webcomponent',
    id: entry.tag,
    category: categoryOf(entry.category),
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

export const hasOptions = (manifest: WidgetManifest): boolean =>
  Object.values(manifest.options.properties).some((child) => !child['x-hidden'])
