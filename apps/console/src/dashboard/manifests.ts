import type { WidgetSchema } from '@opendatahub/widgets/core'
import type { AppConfig } from '@opendatahub/config'
import catalogue from './catalogue.generated.json'
import type { Hints } from './layout.ts'
import { storeOptions } from './store-options.ts'
import { categories } from './types.ts'
import { trustedWidgets } from './trusted.ts'
import type {
  TrustedPackagedWidget,
  TrustedStoreWidget,
  TrustedWidget,
} from './trusted.ts'
import type {
  ConsoleManifest,
  EmbedderConfig,
  LayoutContext,
  Holder,
  Size,
  StoreManifest,
  WebcomponentManifest,
  WidgetCategory,
  WidgetManifest,
} from './types.ts'

const noOptions: WidgetSchema = { type: 'object', properties: {} }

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
  return categories.includes(id as WidgetCategory)
    ? (id as WidgetCategory)
    : 'account'
}

function packagedManifest(
  entry: TrustedPackagedWidget,
  catalogue: CatalogueEntry[],
): WebcomponentManifest {
  const { kind, tag, ...declared } = entry
  const built = catalogue.find((candidate) => candidate.tag === tag)
  if (!built) {
    throw new Error(
      `${tag} is trusted but @opendatahub/widgets builds no such widget; run pnpm --filter @opendatahub/console run catalogue.`,
    )
  }
  const { url, integrity, category, ...described } = built
  return {
    ...described,
    ...declared,
    source: 'webcomponent',
    delivery: 'packaged',
    id: tag,
    tag,
    category: categoryOf(category),
    scripts: [{ url, integrity }],
  }
}

function storeManifest(entry: TrustedStoreWidget): WebcomponentManifest {
  const { kind, ...declared } = entry
  return {
    ...declared,
    source: 'webcomponent',
    delivery: 'store',
    id: declared.tag,
    version: '',
    scripts: [],
    unavailable: true,
  }
}

/** The manifests of the trusted widgets, in the order the registration lists them. */
export function trustedManifests(
  registration: TrustedWidget[],
  catalogue: CatalogueEntry[],
): (ConsoleManifest | WebcomponentManifest)[] {
  return registration.map((entry) => {
    if (entry.kind === 'console') {
      const { kind, ...manifest } = entry
      return { ...manifest, source: 'console' }
    }
    return entry.kind === 'packaged'
      ? packagedManifest(entry, catalogue)
      : storeManifest(entry)
  })
}

/** Every widget of the webcomponent store that the console does not trust; see `StoreManifest`. */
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

/** The two tiers: the trusted widgets of the registration, then the one manifest of every untrusted store widget. */
export const manifests: WidgetManifest[] = [
  ...trustedManifests(trustedWidgets, catalogue.widgets as CatalogueEntry[]),
  storeWidgetManifest,
]

/**
 * Points the trusted store widgets at the version the environment pins in its store, and checks
 * that the environment gives every trusted element the options only it may set. One without a pin,
 * or whose embedder options the environment cannot fill, stays in the manifests, so a dashboard
 * that holds it keeps its place and options, but is not offered. Called once, before the dashboard
 * is read.
 */
export function configureTrustedWidgets(
  config: EmbedderConfig & Pick<AppConfig, 'trustedStoreWidgets'>,
) {
  for (const manifest of manifests) {
    if (manifest.source !== 'webcomponent') continue
    const embeddable =
      !manifest.embedderOptions || !!manifest.embedderOptions(config)
    if (manifest.delivery !== 'store') {
      manifest.unavailable = !embeddable
      continue
    }
    const pin = config.trustedStoreWidgets?.[manifest.tag]
    manifest.version = pin?.version ?? ''
    manifest.scripts = pin ? pin.scripts.map((script) => ({ ...script })) : []
    manifest.unavailable = !pin || !embeddable
  }
}

/** The tags of the trusted elements: no untrusted store widget may take one. */
export const trustedElementTags: ReadonlySet<string> = new Set(
  manifests.flatMap((manifest) =>
    manifest.source === 'webcomponent' ? [manifest.tag] : [],
  ),
)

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
