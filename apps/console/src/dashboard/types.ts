import type { AppConfig } from '@opendatahub/config'
import type { Options, WidgetSchema } from '@opendatahub/widgets/core'

export type Breakpoint = 'lg' | 'md' | 'xs'

/** Columns and the minimum width of the grid's own container (not the window) for each breakpoint. */
export const breakpoints: Record<Breakpoint, { cols: number; min: number }> = {
  lg: { cols: 12, min: 900 },
  md: { cols: 6, min: 560 },
  xs: { cols: 2, min: 0 },
}

export const breakpointOrder: Breakpoint[] = ['lg', 'md', 'xs']

export const rowHeight = 72
export const gridMargin = 16

/** Widgets on one dashboard; the stored document stays far below IAM's 64 KiB with this many. */
export const MAX_WIDGETS = 24

export interface Cell {
  x: number
  y: number
  w: number
  h: number
}

export interface Size {
  w: number
  h: number
}

export type WidgetLayout = Record<Breakpoint, Cell>

export interface Pinned {
  /** Tool that sent the pin, from the allowlist. */
  tool: string
  kind: string
  at: string
}

/**
 * A component of the webcomponent store, as the person confirmed it: trust is given per version,
 * so the hash they saw is kept, and a version whose file has another hash is not loaded.
 */
export interface StoreRef {
  /** The component's uuid in the store. */
  id: string
  /** The store's version tag. */
  version: string
  /** The custom element's tag, as the store's descriptor named it. */
  tag: string
  /** `sha384-…` of each script of the version, in the order the store's descriptor lists them. */
  integrity: string[]
  /** The component's title in the store, shown while its descriptor is read. */
  title: string
}

/** One widget on the dashboard as stored in user data. */
export interface PlacedWidget {
  id: string
  /** Manifest id: the custom element's tag, or `console.<name>` for a widget the console draws itself. */
  type: string
  options: Options
  layout: WidgetLayout
  pinned?: Pinned
  /** Set on an untrusted widget of the webcomponent store (type `store`). */
  store?: StoreRef
}

/**
 * The value of user data `console.dashboard`. Concurrent writes are told apart by IAM's ETag of
 * the namespace, not by a counter in the document.
 */
export interface DashboardDoc {
  schema: 1
  updatedAt: string
  /** Breakpoints the person arranged by hand; the others are derived from `lg` on load. */
  custom: Breakpoint[]
  widgets: PlacedWidget[]
}

export type WidgetCategory =
  'layout' | 'maps' | 'charts' | 'shortcuts' | 'account' | 'updates'

/** The order the catalogue lists them in: what lays the dashboard out comes first. */
export const categories: WidgetCategory[] = [
  'layout',
  'account',
  'shortcuts',
  'maps',
  'charts',
  'updates',
]

interface ManifestBase {
  /** Custom element tag, or `console.<name>`. */
  id: string
  /** English fallbacks; the console shows its translations when it has them. */
  title: string
  description: string
  category: WidgetCategory
  /**
   * How the grid frames the widget: `card` is a bordered tile with a title bar, `plain` shows the
   * content alone, for headings, text and links that lay the dashboard out.
   */
  frame?: 'card' | 'plain'
  defaultSize: Size
  minSize: Size
  maxSize?: Size
  /**
   * What the widget needs where the grid is narrow, applied to a layout derived from the wide one:
   * a taller frame for content that stacks, or the full width of a phone.
   */
  narrow?: { md?: { h: number }; xs?: { w?: 1 | 2; h?: number } }
  /** `<client id>:<role>` in the person's access (`/v1/me/access`); neither offered nor drawn without it. */
  requiredRole?: string
  /** Removed from the catalogue and refused by pin links; widgets already placed keep working. */
  hidden?: boolean
  options: WidgetSchema
  /**
   * Corrects the options a link, a document or the form gives the widget; `schema` is the one the
   * form edits them with. Without it they are checked against `schema` (or `options`) and the
   * options only an embedder sets are removed.
   */
  normaliseOptions?: (
    input: unknown,
    schema?: WidgetSchema,
  ) => NormalisedOptions
  /** Draws the widget in place of the console's own hosts: a name in the components' `widgetRenderers`. */
  renderer?: WidgetRenderer
  /** Third-party code the console did not review: labelled Risky and found by Highlight risky. */
  risky?: boolean
}

export interface NormalisedOptions {
  options: Options
  /** The options that were changed or dropped, as the schema validator names them. */
  errors: string[]
}

/** The renderers a manifest may name; each is registered once, in `widgetRenderers`. */
export type WidgetRenderer = 'store-frame'

/**
 * An API the console sends the person's token to. A trusted element that declares one gets a
 * `fetcher` that adds the token to that API's requests and to nothing else.
 */
export type TokenApi = 'catalog'

/** The configuration an element's embedder options are read from. */
export type EmbedderConfig = Pick<
  AppConfig,
  'catalogApiUrl' | 'appUrls' | 'mapStyleUrl' | 'timeseriesApiUrl'
>

/** A file of a trusted element and its `sha384-…`; the browser refuses it when it differs. */
export interface ElementScript {
  url: string
  integrity: string
}

export interface WebcomponentManifest extends ManifestBase {
  source: 'webcomponent'
  tag: string
  /**
   * `packaged`: built in `@opendatahub/widgets` and served by the console from its own origin.
   * `store`: a version of the webcomponent store the environment pins.
   */
  delivery: 'packaged' | 'store'
  /** The version of the console's file, or the store's version tag once the environment pinned one. */
  version: string
  /** The files that define the element, loaded in order; none for a store element without a pin. */
  scripts: ElementScript[]
  /** A store element the environment pins no version of: not offered, and where a dashboard holds one it says so and keeps it. */
  unavailable?: boolean
  /** The API whose requests carry the person's token; without it the element gets no token. */
  token?: TokenApi
  /**
   * Options only the console sets, from its configuration; never from a document or a link.
   * Undefined where the environment lacks what the element needs: it is then not offered.
   */
  embedderOptions?: (config: EmbedderConfig) => Options | undefined
  /**
   * `map`: the element keeps its view in the dashboard's address, reporting it with
   * `odh-map-state` and taking it back with `flyTo`.
   */
  addressState?: 'map'
}

/** What a dashboard depends on besides its widgets: how many tools the person has, and where the Databrowser is. */
export interface LayoutContext {
  tools: number
  /** Where the Databrowser is, when the environment says. The standard shortcuts and the table links of older dashboards open it. Without it the shortcuts are left out, and a stored table link stays as it was until a read that has the origin, so its filters, columns and sort are not lost. */
  databrowserOrigin?: string
}

export interface ConsoleManifest extends ManifestBase {
  source: 'console'
  /** `narrow` computed from the context, for a widget whose content decides its height. */
  narrowFor?: (context: LayoutContext) => NonNullable<ManifestBase['narrow']>
  /** The size a new widget starts with, for one whose content decides its height. */
  defaultSizeFor?: (context: LayoutContext) => Size
}

/**
 * The one manifest of every untrusted widget of the webcomponent store: what it is comes from the store at
 * run time (`PlacedWidget.store`), so the manifest holds only the grid's limits. Never offered by
 * the catalogue; its options are kept as given and checked against the store's list when drawn.
 */
export interface StoreManifest extends ManifestBase {
  source: 'store'
}

export type WidgetManifest =
  WebcomponentManifest | ConsoleManifest | StoreManifest

/** What decides whether a person may have a widget: the roles they hold, as `<client id>:<role>`. */
export interface Holder {
  roles: ReadonlySet<string>
}
