import type { Language, SnippetCode, TokenMode } from './types.ts'

/**
 * The prose of a plan, by id, for the app to translate: the messages sit under
 * `discovery.distribution.getData.plan.<id>` of `@opendatahub/i18n`, with the values as placeholders.
 * A text marks code with backticks.
 */
export const planTextIds = [
  'recipe.try',
  'recipe.allRecords',
  'recipe.allRows',
  'content.returns',
  'content.returnsEntity',
  'content.paging',
  'content.noteFirstPage',
  'content.noteFields',
  'content.noteAll',
  'content.noteClosed',
  'content.trySummary',
  'content.allSummary',
  'timeseries.returnsLatest',
  'timeseries.returnsStations',
  'timeseries.paging',
  'timeseries.responseFlat',
  'timeseries.noteSelect',
  'timeseries.noteQuote',
  'timeseries.noteClosed',
  'timeseries.trySummary',
  'timeseries.allSummary',
  'file.paging',
  'file.title',
  'file.summary',
  'gtfs.returns',
  'gtfs.noteSize',
  'gtfs.noteUnzip',
  'gtfsRt.returnsProtobuf',
  'gtfsRt.returnsJson',
  'gtfsRt.format',
  'gtfsRt.paging',
  'gtfsRt.noteJsonToo',
  'gtfsRt.noteProtobufToo',
  'gtfsRt.noteSnapshot',
  'gtfsRt.noteBindings',
  'gtfsRt.feedProtobuf',
  'gtfsRt.feedJson',
  'gtfsRt.feedSummary',
  'siri.returns',
  'siri.returnsEntity',
  'siri.noteSize',
  'siri.noteDataset',
  'netex.returns',
  'netex.noteSize',
  'netex.noteEtag',
  'gbfs.returns',
  'gbfs.request',
  'gbfs.paging',
  'gbfs.noteFeeds',
  'gbfs.noteTtl',
  'gbfs.trySummary',
  'gbfs.feedTitle',
  'gbfs.feedSummary',
  'auth.none',
  'auth.optional',
  'auth.required',
] as const

export type PlanTextId = (typeof planTextIds)[number]

export interface PlanText {
  id: PlanTextId
  values?: Record<string, string | number>
}

export const text = (id: PlanTextId, values?: PlanText['values']): PlanText =>
  values ? { id, values } : { id }

export type FactLabel =
  'request' | 'paging' | 'response' | 'authentication' | 'format'

export interface PlanFact {
  label: FactLabel
  /** A string is shown as it is (an address, a media type); a text is translated. */
  value: string | PlanText
}

export interface PlanLink {
  kind: 'documentation' | 'description'
  href: string
}

export interface Recipe {
  id: 'try' | 'all' | 'download' | 'feed'
  title: PlanText
  summary: PlanText
  code: Record<Language, SnippetCode>
}

export interface GetDataPlan {
  returns: PlanText
  token: TokenMode
  facts: PlanFact[]
  links: PlanLink[]
  notes: PlanText[]
  recipes: Recipe[]
}
