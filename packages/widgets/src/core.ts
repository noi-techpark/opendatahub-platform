// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// Schemas, option handling and URL builders, without any element: what a host that only configures or links to
// widgets imports. Nothing here reaches the DOM.
import changelogSchema from './native/changelog.schema.json'
import linkSchema from './native/link.schema.json'
import sectionTitleSchema from './native/section-title.schema.json'
import textSchema from './native/text.schema.json'
import timeseriesSchema from './timeseries-chart/schema.json'
import type { WidgetSchema } from './schema.ts'

export { normalizeOptions, kebab, camel } from './schema.ts'
export type {
  NormalizeResult,
  OptionSchema,
  Options,
  WidgetSchema,
} from './schema.ts'
export { linkHost, linkUrl } from './native/link.ts'
export { filterExpression, tableUrl } from './databrowser/url.ts'
export type {
  FilterOperator,
  TableButton,
  TableFilter,
} from './databrowser/url.ts'
export {
  effectiveAggregation,
  longestRange,
  seriesUrl,
  stationsUrl,
  parseStations,
} from './timeseries-chart/data.ts'
export type {
  Aggregation,
  Period,
  Station,
  Statistic,
} from './timeseries-chart/data.ts'
export type { Fetcher } from './base-types.ts'
export { languages, resolveLanguage } from './language.ts'
export type { Language } from './language.ts'

export const schemas: Record<string, WidgetSchema> = {
  'odh-timeseries-chart': timeseriesSchema as WidgetSchema,
}

/** The options of the widgets a host draws itself, with no element behind them: layout widgets and the link. Keyed by the host's manifest id. */
export const nativeSchemas: Record<string, WidgetSchema> = {
  'console.section-title': sectionTitleSchema as WidgetSchema,
  'console.text': textSchema as WidgetSchema,
  'console.link': linkSchema as WidgetSchema,
  'console.changelog': changelogSchema as WidgetSchema,
}
