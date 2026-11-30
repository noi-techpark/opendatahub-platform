import type { MapFeatureInput } from 'opendatahub-vue-design/map'
import { FeedError, readCapped, readCappedBytes } from '../feed.ts'
import { maxFeedBytes } from '../live.ts'
import { decodeGtfsRtJson, decodeSiriVm } from './live-decode.ts'
import { decodeGtfsRtProtobuf } from './live-protobuf.ts'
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
  'gtfs-rt-protobuf': 'application/x-protobuf',
  'siri-vm-xml': 'application/xml, text/xml',
}

type Decoder = (response: Response, cap: number) => Promise<MapFeatureInput[]>

const decoders: Record<LiveFeedSpec['kind'], Decoder> = {
  'gtfs-rt-json': async (response, cap) =>
    decodeGtfsRtJson(await readCapped(response, cap)),
  'siri-vm-xml': async (response, cap) =>
    decodeSiriVm(await readCapped(response, cap)),
  'gtfs-rt-protobuf': async (response, cap) =>
    decodeGtfsRtProtobuf(await readCappedBytes(response, cap)),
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
  /** A reader the poller dropped or replaced must neither read nor schedule again. */
  const current = (reader: Reader) =>
    readers.get(reader.feed.layerId) === reader

  function clear(reader: Reader) {
    if (reader.timer !== undefined) clearTimeout(reader.timer)
    reader.timer = undefined
  }

  /** Stops the timer and the read in flight; the controller is forgotten first, so the read's own cleanup finds it gone. */
  function cancel(reader: Reader) {
    clear(reader)
    const controller = reader.controller
    reader.controller = undefined
    controller?.abort()
  }

  function schedule(reader: Reader) {
    clear(reader)
    if (stopped || hidden() || !current(reader)) return
    const wait =
      reader.failures === 0
        ? reader.feed.intervalMs
        : Math.min(
            reader.feed.intervalMs * 2 ** Math.min(reader.failures - 1, 10),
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
    return decoders[feed.kind](response, cap)
  }

  /** A read that takes longer than one interval has failed: a hung feed must not hold its layer's schedule. */
  async function read(reader: Reader) {
    if (stopped || !current(reader)) return
    cancel(reader)
    const controller = new AbortController()
    reader.controller = controller
    const { feed } = reader
    let timedOut = false
    const deadline = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, feed.intervalMs)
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
      if (controller.signal.aborted && !timedOut) return
      reader.failures += 1
      const error = timedOut
        ? new FeedError('timeout')
        : failure instanceof FeedError
          ? failure
          : new FeedError('status')
      options.onStatus(feed.layerId, {
        state: 'error',
        error,
        url: feed.url,
        failures: reader.failures,
      })
    } finally {
      clearTimeout(deadline)
      if (reader.controller === controller) {
        reader.controller = undefined
        schedule(reader)
      }
    }
  }

  function onVisibility() {
    for (const reader of readers.values()) {
      if (hidden()) {
        cancel(reader)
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
        readers.delete(layerId)
        cancel(reader)
      }
      for (const feed of feeds) {
        const known = readers.get(feed.layerId)
        if (known && known.feed.url === feed.url) {
          known.feed = feed
          continue
        }
        if (known) cancel(known)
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
      for (const reader of readers.values()) cancel(reader)
      readers.clear()
    },
  }
}
