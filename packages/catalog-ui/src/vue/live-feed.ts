import {
  maxFeedBytes,
  pollInterval,
  sampleOf,
  type LiveFeed,
} from '../core/index.ts'
import { usePolling } from './polling.ts'

export class FeedError extends Error {
  constructor(
    readonly reason: 'status' | 'size' | 'format',
    readonly status?: number,
  ) {
    super(reason)
    this.name = 'FeedError'
  }
}

export async function loadSample(feed: LiveFeed, signal?: AbortSignal) {
  const response = await fetch(feed.url, {
    headers: { Accept: feed.accept },
    signal,
  })
  if (!response.ok) throw new FeedError('status', response.status)
  const length = Number(response.headers.get('content-length'))
  if (length > maxFeedBytes) throw new FeedError('size')
  const payload = await response.text()
  try {
    return sampleOf(payload, feed.format)
  } catch {
    throw new FeedError('format')
  }
}

/** The browser reads the feed directly; the catalog never proxies it. */
export function useLiveFeed(feed: LiveFeed) {
  return usePolling((signal) => loadSample(feed, signal), pollInterval)
}
