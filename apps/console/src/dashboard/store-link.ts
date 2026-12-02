import { decodePayload, MAX_PAYLOAD_CHARS } from '@opendatahub/pin'
import { storeId, storeVersion } from './store-ref.ts'
import { isObject } from './untrusted.ts'

/** The path of an "Add to console" link of the webcomponent store. */
export const STORE_LINK_PATH = '/add'
export const STORE_LINK_VERSION = '1'

/**
 * What an "Add to console" link asks for: a component, one concrete version and the values its
 * options had in the store, as strings. It names no script and no hash; those come from the store.
 */
export interface StoreRequest {
  id: string
  version: string
  options: Record<string, string>
}

export type StoreLinkFailure =
  | 'parameters'
  | 'unsupported-version'
  | 'not-store'
  | 'id'
  | 'version'
  | 'too-large'
  | 'options'

export type StoreLinkResult =
  { ok: true; request: StoreRequest } | { ok: false; failure: StoreLinkFailure }

function optionsOf(encoded: string): Record<string, string> | undefined {
  if (encoded === '') return {}
  let decoded: unknown
  try {
    decoded = decodePayload(encoded)
  } catch {
    return undefined
  }
  if (!isObject(decoded)) return undefined
  const entries = Object.entries(decoded)
  if (!entries.every(([, value]) => typeof value === 'string')) return undefined
  return Object.fromEntries(entries) as Record<string, string>
}

const parameters = ['v', 'source', 'id', 'version', 'options'] as const

type StoreLinkQuery = Partial<Record<(typeof parameters)[number], string>>

/** The query as plain strings, or nothing when it has another parameter or one of them twice. */
function queryOf(query: Record<string, unknown>): StoreLinkQuery | undefined {
  const out: StoreLinkQuery = {}
  for (const [key, value] of Object.entries(query)) {
    const known = parameters.find((name) => name === key)
    if (!known || typeof value !== 'string') return undefined
    out[known] = value
  }
  return out
}

/**
 * Reads the query of `/add`, as the router parsed it (a parameter given twice is a list). The link
 * is untrusted, so anything unexpected refuses it whole.
 */
export function parseStoreLink(
  query: Record<string, unknown>,
): StoreLinkResult {
  const params = queryOf(query)
  if (!params) return { ok: false, failure: 'parameters' }
  if (params.v !== STORE_LINK_VERSION) {
    return { ok: false, failure: 'unsupported-version' }
  }
  if (params.source !== 'store') return { ok: false, failure: 'not-store' }
  const id = params.id ?? ''
  if (!storeId.test(id)) return { ok: false, failure: 'id' }
  const version = params.version ?? ''
  if (!storeVersion.test(version) || version === 'latest') {
    return { ok: false, failure: 'version' }
  }
  const encoded = params.options ?? ''
  if (encoded.length > MAX_PAYLOAD_CHARS) {
    return { ok: false, failure: 'too-large' }
  }
  const options = optionsOf(encoded)
  if (!options) return { ok: false, failure: 'options' }
  return { ok: true, request: { id: id.toLowerCase(), version, options } }
}

/**
 * A store link kept while the person turns store widgets on, to be opened again afterwards: only a
 * path of this console's `/add`, never another page or origin.
 */
export function resumableStoreLink(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.startsWith(`${STORE_LINK_PATH}?`)) {
    return undefined
  }
  return value
}
