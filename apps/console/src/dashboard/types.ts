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

/** One widget on the dashboard as stored in user data. */
export interface PlacedWidget {
  id: string
  /** Manifest id: the custom element's tag, or `console.<name>` for a widget the console draws itself. */
  type: string
  options: Options
  layout: WidgetLayout
  pinned?: Pinned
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
  'layout' | 'maps' | 'charts' | 'shortcuts' | 'account'

/** The order the catalogue lists them in: what lays the dashboard out comes first. */
export const categories: WidgetCategory[] = [
  'layout',
  'account',
  'shortcuts',
  'maps',
  'charts',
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
  /** Removed from the catalogue for new additions; widgets already placed keep working. */
  hidden?: boolean
  options: WidgetSchema
}

export interface WebcomponentManifest extends ManifestBase {
  source: 'webcomponent'
  tag: string
  version: string
  /** Immutable path of the single-file ES module on the console's own origin, or the store's address once `configureStoreWidgets` has set it. */
  url: string
  /** `sha384-…` of the file at `url`. */
  integrity: string
  /** Loaded from the webcomponent store at the address the environment names, not served by the console. */
  store?: boolean
  /** A store widget the environment names no file for: not offered, and where a dashboard holds one it says so and keeps it. */
  unavailable?: boolean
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

export type WidgetManifest = WebcomponentManifest | ConsoleManifest

/** What decides whether a person may have a widget: the roles they hold, as `<client id>:<role>`. */
export interface Holder {
  roles: ReadonlySet<string>
}
