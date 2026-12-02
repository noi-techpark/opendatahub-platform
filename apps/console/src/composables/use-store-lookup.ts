import { useAppContext } from '../context.ts'
import type { AppContext } from '../context.ts'
import { trustedElementTags } from '../dashboard/manifests.ts'
import { lookupStoreWidget } from '../dashboard/store-api.ts'
import type { StoreLookup } from '../dashboard/store-api.ts'
import { useStoreGate } from './use-store-gate.ts'

/** How long a descriptor the store answered is reused before it is read again. */
export const STORE_LOOKUP_TTL_MS = 5 * 60_000

interface Entry {
  at: number
  answer: Promise<StoreLookup>
}

// One cache per app, keyed by its context, so two apps (or two tests) never share an answer.
const caches = new WeakMap<AppContext, Map<string, Entry>>()

function cacheOf(context: AppContext): Map<string, Entry> {
  let cache = caches.get(context)
  if (!cache) {
    cache = new Map()
    caches.set(context, cache)
  }
  return cache
}

/**
 * The store's descriptors of the versions on the dashboard: every frame and the add flow of one
 * version share an answer for `STORE_LOOKUP_TTL_MS`. A failed read is tried again next time. Nothing
 * is read while the store gate keeps store widgets from this person, or for a blocked version.
 */
export function useStoreLookup(now: () => number = Date.now) {
  const context = useAppContext()
  const { config } = context
  const gate = useStoreGate()
  const settings = gate.deployment
  const cache = cacheOf(context)

  function lookup(id: string, version: string): Promise<StoreLookup> {
    if (!settings || !gate.allowed.value) {
      return Promise.resolve({ ok: false, failure: 'unreachable' })
    }
    const block = gate.blockOf(id, version)
    if (block) {
      return Promise.resolve({
        ok: false,
        failure: 'blocked',
        ...(block.reason ? { reason: block.reason } : {}),
      })
    }
    const key = `${id}@${version}`
    const known = cache.get(key)
    if (known && now() - known.at < STORE_LOOKUP_TTL_MS) return known.answer
    const answer = lookupStoreWidget(
      {
        apiUrl: settings.apiUrl,
        origins: settings.origins,
        requireHttps: config.environment !== 'local',
        trustedTags: trustedElementTags,
      },
      id,
      version,
    ).then((result) => {
      if (!result.ok && cache.get(key)?.answer === answer) cache.delete(key)
      return result
    })
    cache.set(key, { at: now(), answer })
    return answer
  }

  return { gate, settings, lookup }
}
