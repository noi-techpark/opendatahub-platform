import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { gtfsProtobufSample, gtfsSample } from '../../../test/samples.ts'
import { FeedError } from '../feed.ts'
import type { LiveFeedSpec } from './layers.ts'
import { createLivePoller, type LiveStatus } from './live-poller.ts'

const feed = (layerId = 'a', url = `https://feed.example/${layerId}`) =>
  ({ layerId, url, kind: 'gtfs-rt-json', intervalMs: 20_000 }) as LiveFeedSpec

class Page extends EventTarget {
  visibilityState: DocumentVisibilityState = 'visible'
  hide(hidden: boolean) {
    this.visibilityState = hidden ? 'hidden' : 'visible'
    this.dispatchEvent(new Event('visibilitychange'))
  }
}

function setup(answers: Array<() => Response | Promise<Response>>) {
  const page = new Page()
  const fetch = vi.fn(async () => {
    const next = answers.length > 1 ? answers.shift()! : answers[0]!
    return next()
  })
  const features: Array<[string, number]> = []
  const statuses: Array<[string, LiveStatus]> = []
  const poller = createLivePoller({
    fetch: fetch as unknown as typeof globalThis.fetch,
    page: page as unknown as Document,
    now: () => Date.now(),
    onFeatures: (id, list) => features.push([id, list.length]),
    onStatus: (id, status) => statuses.push([id, status]),
  })
  return { page, fetch, features, statuses, poller }
}

const good = () => new Response(gtfsSample)
const failing = () => new Response('', { status: 503 })

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('the live poller', () => {
  it('reads at once, then every 20 s, and reports the positions each time', async () => {
    const { poller, fetch, features } = setup([good])
    poller.setFeeds([feed()])
    await vi.advanceTimersByTimeAsync(0)
    expect(fetch).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(features).toEqual([
      ['a', 3],
      ['a', 3],
    ])
    poller.stop()
  })

  it('asks for the feed without credentials', async () => {
    const { poller, fetch } = setup([good])
    poller.setFeeds([feed()])
    await vi.advanceTimersByTimeAsync(0)
    expect(fetch.mock.calls[0]).toEqual([
      'https://feed.example/a',
      expect.objectContaining({ credentials: 'omit' }),
    ])
    poller.stop()
  })

  it('asks for a protobuf feed as bytes and reports its vehicles', async () => {
    const { poller, fetch, features, statuses } = setup([
      () => new Response(gtfsProtobufSample()),
    ])
    poller.setFeeds([{ ...feed(), kind: 'gtfs-rt-protobuf' }])
    await vi.advanceTimersByTimeAsync(0)
    expect(fetch.mock.calls[0]).toEqual([
      'https://feed.example/a',
      expect.objectContaining({
        headers: { Accept: 'application/x-protobuf' },
      }),
    ])
    expect(features).toEqual([['a', 3]])
    expect(statuses[0]![1]).toMatchObject({ state: 'ok', count: 3 })
    poller.stop()
  })

  it('reports a protobuf answer that is not a feed as a format error', async () => {
    const { poller, statuses } = setup([() => new Response('<html></html>')])
    poller.setFeeds([{ ...feed(), kind: 'gtfs-rt-protobuf' }])
    await vi.advanceTimersByTimeAsync(0)
    expect(statuses[0]![1]).toMatchObject({
      state: 'error',
      error: new FeedError('format'),
    })
    poller.stop()
  })

  it('reads nothing while the tab is hidden and once as it returns', async () => {
    const { poller, fetch, page } = setup([good])
    poller.setFeeds([feed()])
    await vi.advanceTimersByTimeAsync(0)
    page.hide(true)
    await vi.advanceTimersByTimeAsync(120_000)
    expect(fetch).toHaveBeenCalledTimes(1)
    page.hide(false)
    await vi.advanceTimersByTimeAsync(0)
    expect(fetch).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(fetch).toHaveBeenCalledTimes(3)
    poller.stop()
  })

  it('does not start reading in a hidden tab', async () => {
    const { poller, fetch, page } = setup([good])
    page.visibilityState = 'hidden'
    poller.setFeeds([feed()])
    await vi.advanceTimersByTimeAsync(60_000)
    expect(fetch).not.toHaveBeenCalled()
    poller.stop()
  })

  it('waits 20 s after the first failure, then 40 and 80, up to five minutes, and keeps the last positions', async () => {
    const { poller, fetch, features, statuses } = setup([good, failing])
    poller.setFeeds([feed()])
    await vi.advanceTimersByTimeAsync(0)
    expect(features).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(fetch).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(19_999)
    expect(fetch).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(1)
    expect(fetch).toHaveBeenCalledTimes(3)
    await vi.advanceTimersByTimeAsync(39_999)
    expect(fetch).toHaveBeenCalledTimes(3)
    await vi.advanceTimersByTimeAsync(1)
    expect(fetch).toHaveBeenCalledTimes(4)
    await vi.advanceTimersByTimeAsync(80_000)
    expect(fetch).toHaveBeenCalledTimes(5)
    await vi.advanceTimersByTimeAsync(160_000)
    expect(fetch).toHaveBeenCalledTimes(6)
    await vi.advanceTimersByTimeAsync(299_999)
    expect(fetch).toHaveBeenCalledTimes(6)
    await vi.advanceTimersByTimeAsync(1)
    expect(fetch).toHaveBeenCalledTimes(7)
    expect(features).toHaveLength(1)
    expect(statuses.at(-1)![1]).toMatchObject({ state: 'error', failures: 6 })
    poller.stop()
  })

  it('starts again at 20 s after a good read', async () => {
    const { poller, fetch } = setup([failing, good, good])
    poller.setFeeds([feed()])
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(fetch).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(fetch).toHaveBeenCalledTimes(3)
    poller.stop()
  })

  it('reports an answer over the cap as a size error with the address', async () => {
    const page = new Page()
    const statuses: LiveStatus[] = []
    const poller = createLivePoller({
      fetch: (async () => new Response('x'.repeat(100))) as typeof fetch,
      page: page as unknown as Document,
      maxBytes: 50,
      onFeatures: () => {},
      onStatus: (_, status) => statuses.push(status),
    })
    poller.setFeeds([feed()])
    await vi.advanceTimersByTimeAsync(0)
    expect(statuses[0]).toMatchObject({
      state: 'error',
      url: 'https://feed.example/a',
    })
    expect((statuses[0] as { error: FeedError }).error.reason).toBe('size')
    poller.stop()
  })

  it('reports an answer that is not a feed as a format error, and a failed fetch as an error', async () => {
    const { poller, statuses } = setup([
      () => new Response('<html></html>'),
      () => Promise.reject(new TypeError('network')),
    ])
    poller.setFeeds([feed()])
    await vi.advanceTimersByTimeAsync(0)
    expect((statuses[0]![1] as { error: FeedError }).error.reason).toBe(
      'format',
    )
    await vi.advanceTimersByTimeAsync(20_000)
    expect(statuses[1]![1]).toMatchObject({ state: 'error' })
    poller.stop()
  })

  it('reads each layer on its own: one failing does not stop the other', async () => {
    const features: string[] = []
    const statuses: string[] = []
    const poller = createLivePoller({
      fetch: (async (url: string) =>
        url.endsWith('/bad') ? failing() : good()) as unknown as typeof fetch,
      page: new Page() as unknown as Document,
      onFeatures: (id) => features.push(id),
      onStatus: (id, status) => statuses.push(`${id}:${status.state}`),
    })
    poller.setFeeds([feed('bad'), feed('fine')])
    await vi.advanceTimersByTimeAsync(0)
    expect(features).toEqual(['fine'])
    expect(statuses.sort()).toEqual(['bad:error', 'fine:ok'])
    poller.stop()
  })

  it('stops reading a layer that is no longer asked for, and does not restart one that is', async () => {
    const { poller, fetch } = setup([good])
    poller.setFeeds([feed('a'), feed('b')])
    await vi.advanceTimersByTimeAsync(0)
    expect(fetch).toHaveBeenCalledTimes(2)
    poller.setFeeds([feed('a')])
    await vi.advanceTimersByTimeAsync(20_000)
    expect(fetch).toHaveBeenCalledTimes(3)
    poller.stop()
  })

  it('reads on demand and is silent after stop', async () => {
    const { poller, fetch } = setup([good])
    poller.setFeeds([feed()])
    await vi.advanceTimersByTimeAsync(0)
    await poller.refresh('a')
    expect(fetch).toHaveBeenCalledTimes(2)
    poller.stop()
    await vi.advanceTimersByTimeAsync(120_000)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  describe('with a read that does not end', () => {
    /** A fetch that answers when asked to and never otherwise, and ends when its signal does. */
    function hanging() {
      const asked: string[] = []
      const fetch = vi.fn(async (url: string, init: RequestInit) => {
        asked.push(url)
        const answer = answers.get(url)
        if (answer) return answer()
        return new Promise<Response>((_, reject) =>
          init.signal!.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          ),
        )
      })
      return { asked, fetch }
    }
    const answers = new Map<string, () => Response>()

    function create(fetch: ReturnType<typeof hanging>['fetch']) {
      const statuses: LiveStatus[] = []
      const poller = createLivePoller({
        fetch: fetch as unknown as typeof globalThis.fetch,
        page: new Page() as unknown as Document,
        onFeatures: () => {},
        onStatus: (_, status) => statuses.push(status),
      })
      return { poller, statuses }
    }

    beforeEach(() => answers.clear())

    it('fails a read that takes longer than one interval, as a timeout, and goes on', async () => {
      const { fetch, asked } = hanging()
      const { poller, statuses } = create(fetch)
      poller.setFeeds([feed()])
      await vi.advanceTimersByTimeAsync(19_999)
      expect(statuses).toEqual([])
      await vi.advanceTimersByTimeAsync(1)
      expect(statuses).toHaveLength(1)
      expect((statuses[0] as { error: FeedError }).error.reason).toBe('timeout')
      await vi.advanceTimersByTimeAsync(20_000)
      expect(asked).toHaveLength(2)
      poller.stop()
    })

    it('does not read again for a layer that was dropped while it was reading', async () => {
      const { fetch, asked } = hanging()
      const { poller, statuses } = create(fetch)
      poller.setFeeds([feed()])
      await vi.advanceTimersByTimeAsync(5_000)
      poller.setFeeds([])
      await vi.advanceTimersByTimeAsync(600_000)
      expect(asked).toHaveLength(1)
      expect(statuses).toEqual([])
      poller.stop()
    })

    it('reads a layer whose address changed mid-read once, from the new address, with no schedule left over', async () => {
      const { fetch, asked } = hanging()
      answers.set('https://feed.example/new', () => new Response(gtfsSample))
      const { poller } = create(fetch)
      poller.setFeeds([feed('a', 'https://feed.example/old')])
      await vi.advanceTimersByTimeAsync(5_000)
      poller.setFeeds([feed('a', 'https://feed.example/new')])
      await vi.advanceTimersByTimeAsync(0)
      expect(asked).toEqual([
        'https://feed.example/old',
        'https://feed.example/new',
      ])
      await vi.advanceTimersByTimeAsync(60_000)
      expect(asked.filter((url) => url.endsWith('/old'))).toHaveLength(1)
      expect(asked.filter((url) => url.endsWith('/new'))).toHaveLength(4)
      poller.stop()
    })

    it('replaces a read in flight when asked to read now, and reports once', async () => {
      const first = hanging()
      let calls = 0
      const fetch = vi.fn(async (url: string, init: RequestInit) => {
        calls += 1
        if (calls === 1) return first.fetch(url, init)
        return new Response(gtfsSample)
      })
      const features: string[] = []
      const poller = createLivePoller({
        fetch: fetch as unknown as typeof globalThis.fetch,
        page: new Page() as unknown as Document,
        onFeatures: (id) => features.push(id),
        onStatus: () => {},
      })
      poller.setFeeds([feed()])
      await vi.advanceTimersByTimeAsync(1_000)
      await poller.refresh('a')
      expect(features).toEqual(['a'])
      await vi.advanceTimersByTimeAsync(20_000)
      expect(fetch).toHaveBeenCalledTimes(3)
      poller.stop()
    })
  })
})
