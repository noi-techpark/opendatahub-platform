import { decodePayload, MAX_PAYLOAD_CHARS } from '@opendatahub/pin'
import { storeId, storeVersion } from './store-ref.ts'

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
  | 'unsupported-version'
  | 'not-store'
  | 'id'
  | 'version'
  | 'too-large'
  | 'options'

export type StoreLinkResult =
  { ok: true; request: StoreRequest } | { ok: false; failure: StoreLinkFailure }

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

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

/** Reads the query of `/add`; the link is untrusted, so anything unexpected refuses it whole. */
export function parseStoreLink(params: URLSearchParams): StoreLinkResult {
  if (params.get('v') !== STORE_LINK_VERSION) {
    return { ok: false, failure: 'unsupported-version' }
  }
  if (params.get('source') !== 'store')
    return { ok: false, failure: 'not-store' }
  const id = params.get('id') ?? ''
  if (!storeId.test(id)) return { ok: false, failure: 'id' }
  const version = params.get('version') ?? ''
  if (!storeVersion.test(version) || version === 'latest') {
    return { ok: false, failure: 'version' }
  }
  const encoded = params.get('options') ?? ''
  if (encoded.length > MAX_PAYLOAD_CHARS) {
    return { ok: false, failure: 'too-large' }
  }
  const options = optionsOf(encoded)
  if (!options) return { ok: false, failure: 'options' }
  return { ok: true, request: { id: id.toLowerCase(), version, options } }
}
