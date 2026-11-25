import type { MapFeatureInput } from '@odh/design-system/map'
import { FeedError, readCapped } from '../feed.ts'
import { maxFeedBytes } from '../live.ts'
import { decodeGtfsRtJson, decodeSiriVm } from './live-decode.ts'
import type { LiveFeedSpec } from './layers.ts'

/** The longest wait between two reads of a feed that keeps failing. */
export const maxBackoff = 300_000

export type LiveStatus =
  | { state: 'ok'; updatedAt: number; count: number }
  | { state: 'error'; error: FeedError; url: string; failures: number }

export interface LivePollerOptions {
  /** Called with the whole set of positions of a layer after each good read. */
  onFeatures: (layerId: string, features: MapFeatureInput[]) => void
  /** Called after every read, good or not. A failed read leaves the last positions on the map. */
  onStatus: (layerId: string, status: LiveStatus) => void
  fetch?: typeof fetch
  now?: () => number
  maxBytes?: number
  /** The page whose visibility pauses the reads; the global document by default. */
  page?: Pick<
    Document,
    'visibilityState' | 'addEventListener' | 'removeEventListener'
  >
}

export interface LivePoller {
  /** Replaces the feeds that are read: new ones start, gone ones stop, the others are not disturbed. */
  setFeeds: (feeds: LiveFeedSpec[]) => void
  /** Reads one feed, or all of them, now. */
  refresh: (layerId?: string) => Promise<void>
  stop: () => void
}

interface Reader {
  feed: LiveFeedSpec
  timer: ReturnType<typeof setTimeout> | undefined
  controller: AbortController | undefined
  failures: number
}

const accept: Record<LiveFeedSpec['kind'], string> = {
  'gtfs-rt-json': 'application/json',
  'siri-vm-xml': 'application/xml, text/xml',
}

const decoders: Record<
  LiveFeedSpec['kind'],
  (text: string) => MapFeatureInput[]
> = {
  'gtfs-rt-json': decodeGtfsRtJson,
  'siri-vm-xml': decodeSiriVm,
}

/**
 * Reads live feeds for a page that owns the poller (ADR 0019): every `intervalMs`, none while the
 * tab is hidden, one read on return, a longer wait after each failure up to five minutes, no more
 * than 3 MB per answer, no credentials. A failed layer does not stop the others.
 */
export function createLivePoller(options: LivePollerOptions): LivePoller {
  const fetcher = options.fetch ?? ((input, init) => fetch(input, init))
  const now = options.now ?? Date.now
  const cap = options.maxBytes ?? maxFeedBytes
  const page =
    options.page ?? (typeof document === 'undefined' ? undefined : document)
  const readers = new Map<string, Reader>()
  let stopped = false

  const hidden = () => page?.visibilityState === 'hidden'

  function clear(reader: Reader) {
    if (reader.timer !== undefined) clearTimeout(reader.timer)
    reader.timer = undefined
  }

  function schedule(reader: Reader) {
    clear(reader)
    if (stopped || hidden()) return
    const wait = Math.min(
      reader.feed.intervalMs * 2 ** Math.min(reader.failures, 10),
      maxBackoff,
    )
    reader.timer = setTimeout(() => void read(reader), wait)
  }

  async function load(feed: LiveFeedSpec, signal: AbortSignal) {
    const response = await fetcher(feed.url, {
      headers: { Accept: accept[feed.kind] },
      credentials: 'omit',
      signal,
    })
    if (!response.ok) throw new FeedError('status', response.status)
    return decoders[feed.kind](await readCapped(response, cap))
  }

  async function read(reader: Reader) {
    clear(reader)
    reader.controller?.abort()
    const controller = new AbortController()
    reader.controller = controller
    const { feed } = reader
    try {
      const features = await load(feed, controller.signal)
      if (controller.signal.aborted) return
      reader.failures = 0
      options.onFeatures(feed.layerId, features)
      options.onStatus(feed.layerId, {
        state: 'ok',
        updatedAt: now(),
        count: features.length,
      })
    } catch (failure) {
      if (controller.signal.aborted) return
      reader.failures += 1
      const error =
        failure instanceof FeedError ? failure : new FeedError('status')
      options.onStatus(feed.layerId, {
        state: 'error',
        error,
        url: feed.url,
        failures: reader.failures,
      })
    } finally {
      if (reader.controller === controller) {
        reader.controller = undefined
        schedule(reader)
      }
    }
  }

  function onVisibility() {
    for (const reader of readers.values()) {
      if (hidden()) {
        clear(reader)
        reader.controller?.abort()
        reader.controller = undefined
      } else if (!reader.controller) {
        void read(reader)
      }
    }
  }

  page?.addEventListener('visibilitychange', onVisibility)

  return {
    setFeeds(feeds) {
      if (stopped) return
      const wanted = new Set(feeds.map((feed) => feed.layerId))
      for (const [layerId, reader] of readers) {
        if (wanted.has(layerId)) continue
        clear(reader)
        reader.controller?.abort()
        readers.delete(layerId)
      }
      for (const feed of feeds) {
        const known = readers.get(feed.layerId)
        if (known && known.feed.url === feed.url) {
          known.feed = feed
          continue
        }
        if (known) {
          clear(known)
          known.controller?.abort()
        }
        const reader: Reader = {
          feed,
          timer: undefined,
          controller: undefined,
          failures: 0,
        }
        readers.set(feed.layerId, reader)
        if (!hidden()) void read(reader)
      }
    },
    async refresh(layerId) {
      const targets = layerId
        ? [readers.get(layerId)].filter((reader) => reader !== undefined)
        : [...readers.values()]
      await Promise.all(targets.map((reader) => read(reader)))
    },
    stop() {
      stopped = true
      page?.removeEventListener('visibilitychange', onVisibility)
      for (const reader of readers.values()) {
        clear(reader)
        reader.controller?.abort()
      }
      readers.clear()
    },
  }
}
