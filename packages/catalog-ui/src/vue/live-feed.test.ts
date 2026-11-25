import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { FeedError, isPermanent, loadSample } from './live-feed.ts'
import { usePolling } from './polling.ts'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const feed = {
  url: 'https://feed.example/gtfs-rt',
  accept: 'application/json',
  format: 'json' as const,
}

function answer(response: Response) {
  const fetcher = vi.fn(async () => response)
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

function streamed(chunks: string[], init: ResponseInit = {}) {
  const encoder = new TextEncoder()
  const cancelled = vi.fn()
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      const next = chunks.shift()
      if (next === undefined) controller.close()
      else controller.enqueue(encoder.encode(next))
    },
    cancel: cancelled,
  })
  return { response: new Response(body, init), cancelled }
}

async function failure(promise: Promise<unknown>) {
  try {
    await promise
  } catch (error) {
    return error as FeedError
  }
  throw new Error('did not fail')
}

describe('loadSample', () => {
  it('reads a JSON feed and asks for the media type it was told', async () => {
    const fetcher = answer(new Response('{"entity":[{"id":"1"}]}'))
    const sample = await loadSample(feed)
    expect(sample.count).toBe(1)
    expect(fetcher).toHaveBeenCalledWith('https://feed.example/gtfs-rt', {
      headers: { Accept: 'application/json' },
      signal: undefined,
    })
  })

  it('does not fetch a URL that is not http or https', async () => {
    const fetcher = answer(new Response('{}'))
    for (const url of ['javascript:alert(1)', 'file:///etc/passwd', 'x']) {
      expect((await failure(loadSample({ ...feed, url }))).reason).toBe('url')
    }
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('gives up on a body that passes the cap while it is read, whatever Content-Length says', async () => {
    const { response, cancelled } = streamed(
      ['{"entity":[', 'x'.repeat(60), '1]}'],
      {
        headers: { 'content-length': '10' },
      },
    )
    answer(response)
    expect((await failure(loadSample(feed, undefined, 50))).reason).toBe('size')
    expect(cancelled).toHaveBeenCalled()
  })

  it('reads a body in several pieces when it is under the cap', async () => {
    const { response } = streamed([
      '{"entity":',
      '[{"id":"1"},',
      '{"id":"2"}]}',
    ])
    answer(response)
    expect((await loadSample(feed, undefined, 1000)).count).toBe(2)
  })

  it('reports a refused request with its status and a payload of the wrong shape as such', async () => {
    answer(new Response('no', { status: 403 }))
    const refused = await failure(loadSample(feed))
    expect([refused.reason, refused.status]).toEqual(['status', 403])
    answer(new Response('<html>'))
    expect((await failure(loadSample(feed))).reason).toBe('format')
  })
})

describe('isPermanent', () => {
  it('is true for what asking again will not change', () => {
    expect(isPermanent(new FeedError('status', 404))).toBe(true)
    expect(isPermanent(new FeedError('status', 403))).toBe(true)
    expect(isPermanent(new FeedError('size'))).toBe(true)
    expect(isPermanent(new FeedError('format'))).toBe(true)
    expect(isPermanent(new FeedError('url'))).toBe(true)
  })

  it('is false for a server error, a timeout, a rate limit and a network failure', () => {
    for (const status of [500, 503, 408, 429]) {
      expect(isPermanent(new FeedError('status', status))).toBe(false)
    }
    expect(isPermanent(new TypeError('Failed to fetch'))).toBe(false)
  })
})

describe('usePolling after failures', () => {
  it('stops asking after a permanent one, though the person can still read now', async () => {
    vi.useFakeTimers()
    const load = vi.fn(async () => {
      throw new FeedError('status', 404)
    })
    const scope = effectScope()
    const polling = scope.run(() =>
      usePolling(load, 1000, { giveUp: isPermanent }),
    )!
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(load).toHaveBeenCalledTimes(1)
    await polling.refresh()
    expect(load).toHaveBeenCalledTimes(2)
    scope.stop()
  })

  it('waits twice as long after each other failure, up to a limit, and recovers', async () => {
    vi.useFakeTimers()
    let fails = 3
    const load = vi.fn(async () => {
      if (fails-- > 0) throw new Error('down')
      return 'up'
    })
    const scope = effectScope()
    const polling = scope.run(() =>
      usePolling(load, 1000, { maxInterval: 3000 }),
    )!
    await vi.advanceTimersByTimeAsync(0)
    expect(load).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1999)
    expect(load).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(load).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(3000)
    expect(load).toHaveBeenCalledTimes(3)
    await vi.advanceTimersByTimeAsync(3000)
    expect(load).toHaveBeenCalledTimes(4)
    expect(polling.data.value).toBe('up')
    await vi.advanceTimersByTimeAsync(1000)
    expect(load).toHaveBeenCalledTimes(5)
    scope.stop()
  })
})
