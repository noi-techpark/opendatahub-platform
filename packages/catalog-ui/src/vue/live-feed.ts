import {
  httpUrl,
  maxFeedBytes,
  pollInterval,
  sampleOf,
  type LiveFeed,
} from '../core/index.ts'
import { usePolling } from './polling.ts'

export class FeedError extends Error {
  constructor(
    readonly reason: 'status' | 'size' | 'format' | 'url',
    readonly status?: number,
  ) {
    super(reason)
    this.name = 'FeedError'
  }
}

/** The body as text, read in pieces and given up on as soon as it passes the cap, whatever the headers said. */
export async function readCapped(response: Response, cap: number) {
  if (!response.body) {
    const text = await response.text()
    if (new TextEncoder().encode(text).length > cap) throw new FeedError('size')
    return text
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let received = 0
  let text = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    received += value.byteLength
    if (received > cap) {
      await reader.cancel()
      throw new FeedError('size')
    }
    text += decoder.decode(value, { stream: true })
  }
  return text + decoder.decode()
}

export async function loadSample(
  feed: LiveFeed,
  signal?: AbortSignal,
  cap = maxFeedBytes,
) {
  const url = httpUrl(feed.url)
  if (!url) throw new FeedError('url')
  const response = await fetch(url, {
    headers: { Accept: feed.accept },
    signal,
  })
  if (!response.ok) throw new FeedError('status', response.status)
  const payload = await readCapped(response, cap)
  try {
    return sampleOf(payload, feed.format)
  } catch {
    throw new FeedError('format')
  }
}

/**
 * A failure that asking again will not change: the feed is refused (a client error other than
 * a timeout or a rate limit), too big, or not what it should be.
 */
export function isPermanent(error: unknown) {
  if (!(error instanceof FeedError)) return false
  if (error.reason !== 'status') return true
  const status = error.status ?? 0
  return status >= 400 && status < 500 && status !== 408 && status !== 429
}

/**
 * The browser reads the feed directly; the catalog never proxies it. A permanent failure stops
 * the polling (the person can still read it now), others are tried again at growing intervals.
 */
export function useLiveFeed(feed: LiveFeed) {
  return usePolling((signal) => loadSample(feed, signal), pollInterval, {
    giveUp: isPermanent,
  })
}
