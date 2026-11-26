import type {
  DataServiceSummary,
  Distribution,
  StandardName,
} from '../types.ts'

/** `syntax` is the highlighter's name for the language of the code. */
export const languages = [
  { id: 'curl', label: 'curl', syntax: 'bash' },
  { id: 'python', label: 'Python', syntax: 'python' },
  { id: 'javascript', label: 'JavaScript', syntax: 'javascript' },
  { id: 'go', label: 'Go', syntax: 'go' },
  { id: 'java', label: 'Java', syntax: 'java' },
] as const

export type Language = (typeof languages)[number]['id']

export const languageIds: readonly Language[] = languages.map(
  (language) => language.id,
)

/** What the generators read of a distribution: a summary and the full record both fit. */
export type SnippetDistribution = Pick<
  Distribution,
  'id' | 'standard' | 'mediaType' | 'accessURL' | 'providers'
>

/** What the generators read of the data service a distribution names. */
export type SnippetService = Pick<
  DataServiceSummary,
  | 'title'
  | 'authentication'
  | 'documentation'
  | 'endpointDescription'
  | 'maxPageSize'
>

/** `none`: the API ignores a token. `optional`: open data answers without one. `required`: closed data. */
export type TokenMode = 'none' | 'optional' | 'required'

/** The distribution and its data service as the generators use them; every address in the output comes from `accessURL`. */
export interface Target {
  id: string
  standard: { name: StandardName; entity?: string }
  mediaType: string
  accessURL: string
  closed: boolean
  /** The most records one request may ask for; absent when the API sets no known cap. */
  maxPageSize?: number
}

export interface SnippetCode {
  /** Where the person saves the code. */
  filename: string
  code: string
  /** One command that installs what the code imports; absent when the language needs nothing. */
  install?: string
  /** The command that runs the saved file. */
  run: string
}

export const tokenEnv = 'OPENDATAHUB_TOKEN'
