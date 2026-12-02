import type { PinnedScript } from './scripts.ts'
import { storeOptionList } from './store-options.ts'
import type { StoreOptionList } from './store-options.ts'
import { MAX_STORE_SCRIPTS } from './store-ref.ts'
import type { StoreRef } from './types.ts'
import { isElementTag, isObject, sha384 } from './untrusted.ts'

/** One script of a store version, loaded with its hash; `module` when the store's `parameter` says `type="module"`. */
export type StoreScript = PinnedScript

/** A version of a store component as the console runs it, read from the store's API, never from a link. */
export interface StoreWidget {
  ref: StoreRef
  /** Who published it: the first author and their organisation, as the store lists them. */
  publisher: string
  scripts: StoreScript[]
  sizeKb?: number
  options: StoreOptionList
}

export type StoreFailure =
  | 'unreachable'
  | 'not-found'
  | 'malformed'
  | 'no-integrity'
  | 'origin'
  | 'version'
  | 'trusted'
  /** The operator blocked the component or the version in this console; never read from the store. */
  | 'blocked'

export type StoreLookup =
  | { ok: true; widget: StoreWidget }
  /** `reason`: the operator's, with `blocked` only. */
  | { ok: false; failure: StoreFailure; reason?: string }

export interface StoreSettings {
  apiUrl: string
  /** Origins a script may come from: `OPENDATAHUB_STORE_WIDGET_ORIGINS`. */
  origins: string[]
  /** Outside the local environment a script must be https. */
  requireHttps: boolean
  /** The tags of the console's trusted elements, which no store version may name. */
  trustedTags: ReadonlySet<string>
}

const text = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().slice(0, max) : ''

/** A script of the descriptor, when it has a hash and an address on an allowlisted origin. */
export function scriptOf(
  entry: unknown,
  settings: StoreSettings,
): StoreScript | StoreFailure {
  if (!isObject(entry) || typeof entry.url !== 'string') return 'malformed'
  if (typeof entry.integrity !== 'string' || !sha384.test(entry.integrity)) {
    return 'no-integrity'
  }
  let url: URL
  try {
    url = new URL(entry.url)
  } catch {
    return 'malformed'
  }
  const schemes = settings.requireHttps ? ['https:'] : ['https:', 'http:']
  if (
    !schemes.includes(url.protocol) ||
    url.username ||
    url.password ||
    url.hash ||
    !settings.origins.includes(url.origin)
  ) {
    return 'origin'
  }
  const parameter = typeof entry.parameter === 'string' ? entry.parameter : ''
  return {
    url: url.href,
    integrity: entry.integrity,
    module: /\btype\s*=\s*["']?module\b/i.test(parameter),
  }
}

/**
 * A `nomodule` script is the fallback for browsers without modules; every browser that runs the
 * console skips it, so it is neither loaded nor pinned.
 */
function isFallback(entry: unknown): boolean {
  return (
    isObject(entry) &&
    typeof entry.parameter === 'string' &&
    /\bnomodule\b/i.test(entry.parameter)
  )
}

function publisherOf(descriptor: Record<string, unknown>): string {
  const first = Array.isArray(descriptor.authors)
    ? descriptor.authors[0]
    : undefined
  if (!isObject(first)) return ''
  return [text(first.name, 80), text(first.organization, 80)]
    .filter(Boolean)
    .join(', ')
}

async function read(
  fetcher: typeof fetch,
  url: string,
): Promise<Record<string, unknown> | StoreFailure> {
  let response: Response
  try {
    response = await fetcher(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { accept: 'application/json' },
    })
  } catch {
    return 'unreachable'
  }
  if (response.status === 404) return 'not-found'
  if (!response.ok) return 'unreachable'
  try {
    const body: unknown = await response.json()
    return isObject(body) ? body : 'malformed'
  } catch {
    return 'malformed'
  }
}

/** The widget a descriptor of the store describes, or what is wrong with it. */
export function widgetOf(
  descriptor: Record<string, unknown>,
  id: string,
  version: string,
  settings: StoreSettings,
): StoreLookup {
  if (
    String(descriptor.uuid).toLowerCase() !== id.toLowerCase() ||
    descriptor.versionTag !== version
  ) {
    return { ok: false, failure: 'version' }
  }
  const tag = descriptor.tagName
  const listed = Array.isArray(descriptor.scripts) ? descriptor.scripts : []
  if (
    !isElementTag(tag) ||
    listed.length === 0 ||
    listed.length > MAX_STORE_SCRIPTS
  ) {
    return { ok: false, failure: 'malformed' }
  }
  if (settings.trustedTags.has(tag)) return { ok: false, failure: 'trusted' }
  const scripts: StoreScript[] = []
  for (const entry of listed) {
    if (isFallback(entry)) continue
    const script = scriptOf(entry, settings)
    if (typeof script === 'string') return { ok: false, failure: script }
    scripts.push(script)
  }
  if (scripts.length === 0) return { ok: false, failure: 'malformed' }
  const size = descriptor.distSizeTotalKb
  return {
    ok: true,
    widget: {
      ref: {
        id: id.toLowerCase(),
        version,
        tag,
        integrity: scripts.map((script) => script.integrity),
        title: text(descriptor.title, 120) || tag,
      },
      publisher: publisherOf(descriptor),
      scripts,
      ...(typeof size === 'number' && Number.isFinite(size)
        ? { sizeKb: size }
        : {}),
      options: storeOptionList(descriptor.options),
    },
  }
}

/**
 * Reads one version of a store component from its descriptor,
 * `GET /webcomponent/{uuid}/descriptor/{versionTag}`: the scripts with their hashes, the tag and
 * the option list. The answer must be the very version asked for.
 */
export async function lookupStoreWidget(
  settings: StoreSettings,
  id: string,
  version: string,
  fetcher: typeof fetch = fetch,
): Promise<StoreLookup> {
  const url = `${settings.apiUrl.replace(/\/+$/, '')}/webcomponent/${encodeURIComponent(id)}/descriptor/${encodeURIComponent(version)}`
  const descriptor = await read(fetcher, url)
  if (typeof descriptor === 'string') return { ok: false, failure: descriptor }
  return widgetOf(descriptor, id, version, settings)
}
