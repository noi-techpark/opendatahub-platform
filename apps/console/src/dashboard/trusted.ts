import { nativeSchemas } from '@opendatahub/widgets/core'
import type { WidgetSchema } from '@opendatahub/widgets/core'
import catalogue from './catalogue.generated.json'
import type {
  ConsoleManifest,
  WebcomponentManifest,
  WidgetCategory,
} from './types.ts'

/** What the console decides about an element, whoever built it. */
type ElementDeclarations = Partial<
  Pick<
    WebcomponentManifest,
    | 'narrow'
    | 'token'
    | 'embedderOptions'
    | 'addressState'
    | 'requiredRole'
    | 'hidden'
  >
>

/** A Vue component of the console: it uses the session as the rest of the console does. */
export interface TrustedConsoleWidget extends Omit<ConsoleManifest, 'source'> {
  kind: 'console'
}

/** An element of `@opendatahub/widgets`: its file, hash, sizes and options are in its catalogue. */
export interface TrustedPackagedWidget extends ElementDeclarations {
  kind: 'packaged'
  tag: string
}

/**
 * An element of the webcomponent store. The environment pins the reviewed version in its store
 * (`trustedStoreWidgets`: uuid, version tag and every file's SHA-384); the console loads exactly
 * those files in its own page.
 */
export interface TrustedStoreWidget extends ElementDeclarations {
  kind: 'store'
  tag: string
  title: string
  description: string
  category: WidgetCategory
  defaultSize: WebcomponentManifest['defaultSize']
  minSize: WebcomponentManifest['minSize']
  maxSize?: WebcomponentManifest['maxSize']
  options: WidgetSchema
}

export type TrustedWidget =
  TrustedConsoleWidget | TrustedPackagedWidget | TrustedStoreWidget

const noOptions: WidgetSchema = { type: 'object', properties: {} }

/** Grid rows that hold `rows` stacked tool cards under the frame's header, at 72 px a row and 16 px between rows. */
const cellsFor = (rows: number) =>
  Math.max(3, Math.ceil((36 + 24 + rows * 162 + 16) / 88))

/** Options schemas of the store elements this repository publishes, copied from their apps. */
const elements = catalogue.elements as Record<
  string,
  { title: string; description: string; options: WidgetSchema }
>

const map = elements['odh-map-view']!

/**
 * Every widget the console trusts, and the only list of them: these run in the console's page,
 * and only these may be given the person's token. Any other widget of the webcomponent store is
 * untrusted and runs in the sandboxed frame (docs/adr/0001). A store widget joins this list by a
 * reviewed change of this file and a pin in each environment (README, "Adding a trusted widget").
 */
export const trustedWidgets: TrustedWidget[] = [
  {
    kind: 'console',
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
    kind: 'console',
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
    kind: 'console',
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
    kind: 'console',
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
    kind: 'console',
    id: 'console.tokens',
    title: 'Tokens',
    description: 'Your API tokens and when they expire.',
    category: 'account',
    defaultSize: { w: 4, h: 3 },
    minSize: { w: 3, h: 3 },
    options: noOptions,
  },
  {
    kind: 'console',
    id: 'console.changelog',
    title: 'Changelog',
    description:
      'The newest entries of the changelog about the collections, providers, APIs and tools you choose.',
    category: 'updates',
    defaultSize: { w: 6, h: 5 },
    minSize: { w: 3, h: 3 },
    narrow: { xs: { w: 2 } },
    options: nativeSchemas['console.changelog']!,
  },
  {
    kind: 'packaged',
    tag: 'odh-timeseries-chart',
    narrow: { xs: { w: 2 } },
    embedderOptions: (config) =>
      config.timeseriesApiUrl
        ? { apiBase: config.timeseriesApiUrl }
        : undefined,
  },
  {
    kind: 'store',
    tag: 'odh-map-view',
    title: map.title,
    description: map.description,
    category: 'maps',
    defaultSize: { w: 8, h: 6 },
    minSize: { w: 4, h: 4 },
    narrow: { xs: { w: 2 } },
    options: map.options,
    addressState: 'map',
    // Reads the catalog as the person, the API the console itself reads.
    token: 'catalog',
    embedderOptions: (config) => ({
      apiBase: `${config.catalogApiUrl.replace(/\/$/, '')}/v1`,
      catalogSite: config.appUrls.discovery,
      ...(config.mapStyleUrl ? { styleUrl: config.mapStyleUrl } : {}),
    }),
  },
]
