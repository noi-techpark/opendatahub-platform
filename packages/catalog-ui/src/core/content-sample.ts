import type { Distribution } from './types.ts'
import { httpUrl } from './url.ts'

export const contentSampleSize = 3

const maxSampleCharacters = 60_000

/**
 * Where the sample of a content distribution is read: the access URL with the content API's
 * `pagesize` set to a few records and every other query parameter kept. A distribution that is
 * upon request cannot be read without credentials, so it has none.
 */
export function contentSampleUrl(
  distribution: Pick<Distribution, 'standard' | 'accessURL' | 'providers'>,
): string | undefined {
  if (distribution.standard.name !== 'opendatahub-content') return undefined
  if (distribution.providers.some((provider) => provider.closed)) {
    return undefined
  }
  const accessURL = httpUrl(distribution.accessURL)
  if (!accessURL) return undefined
  const url = new URL(accessURL)
  url.searchParams.set('pagesize', String(contentSampleSize))
  return url.toString()
}

export interface ContentSample {
  /** The whole answer as formatted JSON, what a copy takes. */
  text: string
  /** The beginning of `text` that fits on the page; equal to it unless `truncated`. */
  display: string
  /** Records in the answer, when it lists them. */
  shown?: number
  /** Records the source holds, when it says so. */
  total?: number
  empty: boolean
  /** Whether the text is a part of the answer. */
  truncated: boolean
}

function recordsOf(parsed: unknown): unknown[] | undefined {
  if (Array.isArray(parsed)) return parsed
  if (!parsed || typeof parsed !== 'object') return undefined
  for (const key of ['Items', 'items', 'data']) {
    const records = (parsed as Record<string, unknown>)[key]
    if (Array.isArray(records)) return records
  }
  return undefined
}

function totalOf(parsed: unknown): number | undefined {
  if (!parsed || typeof parsed !== 'object') return undefined
  const total = (parsed as Record<string, unknown>).TotalResults
  return typeof total === 'number' ? total : undefined
}

/** The answer of a content API as text to read; throws when the payload is not JSON. */
export function contentSampleOf(payload: string): ContentSample {
  const parsed: unknown = JSON.parse(payload)
  const records = recordsOf(parsed)
  const pretty = JSON.stringify(parsed, null, 2)
  const truncated = pretty.length > maxSampleCharacters
  return {
    text: pretty,
    display: truncated ? `${pretty.slice(0, maxSampleCharacters)}…` : pretty,
    shown: records?.length,
    total: totalOf(parsed),
    empty: records?.length === 0,
    truncated,
  }
}
