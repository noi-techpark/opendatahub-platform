import { useQuery } from '@tanstack/vue-query'
import { contentSampleOf, httpUrl, maxFeedBytes } from '../core/index.ts'
import { FeedError, readCapped } from './live-feed.ts'

export async function loadContentSample(
  url: string,
  signal?: AbortSignal,
  cap = maxFeedBytes,
) {
  const target = httpUrl(url)
  if (!target) throw new FeedError('url')
  const response = await fetch(target, {
    headers: { Accept: 'application/json' },
    signal,
  })
  if (!response.ok) throw new FeedError('status', response.status)
  const payload = await readCapped(response, cap)
  try {
    return contentSampleOf(payload)
  } catch {
    throw new FeedError('format')
  }
}

/**
 * Reads the sample once, when the component using it is shown, and again each time it is shown:
 * the browser reads the source and the catalog stores no records.
 */
export function useContentSample(url: string) {
  return useQuery({
    queryKey: ['content-sample', url],
    queryFn: ({ signal }) => loadContentSample(url, signal),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  })
}
