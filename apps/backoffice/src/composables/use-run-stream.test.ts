import { effectScope, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { settle } from '../../test/support.ts'
import { stepProgress } from './engine-progress.ts'
import { parseStreamError, useRunStream } from './use-run-stream.ts'
import type { LogEntry } from './engine-types.ts'

function entry(seq: number, message = `message ${seq}`): LogEntry {
  return {
    seq,
    at: '2026-11-22T12:00:03.512Z',
    runId: 'run-1',
    stepId: 'geometry',
    level: 'info',
    source: 'script',
    message,
  }
}

const log = (seq: number) =>
  `id: ${seq}\nevent: log\ndata: ${JSON.stringify(entry(seq))}\n\n`

function body(...chunks: string[]) {
  const encoder = new TextEncoder()
  return new ReadableStream<Uint8Array>({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)))
      controller.close()
    },
  })
}

function respond(status: number, ...chunks: string[]) {
  return new Response(status === 200 ? body(...chunks) : null, { status })
}

const scopes: ReturnType<typeof effectScope>[] = []

function start(
  fetcher: typeof fetch,
  extra: Partial<Parameters<typeof useRunStream>[1]> = {},
) {
  const scope = effectScope()
  scopes.push(scope)
  const stream = scope.run(() =>
    useRunStream('run-1', {
      url: (id) => `/orchestrator/flow-runs/${id}/logs/stream`,
      bearer: () => 'secret',
      fetcher,
      baseDelay: 1,
      maxDelay: 2,
      ...extra,
    }),
  )!
  return stream
}

afterEach(() => scopes.splice(0).forEach((scope) => scope.stop()))

describe('useRunStream', () => {
  it('collects log entries and sends the bearer', async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      respond(200, log(1), log(2), 'event: end\ndata: {"id":"run-1"}\n\n'),
    )
    const onEnd = vi.fn()
    const stream = start(fetcher, { onEnd })
    await settle()
    expect(stream.entries.value.map((item) => item.seq)).toEqual([1, 2])
    expect(stream.state.value).toBe('ended')
    expect(onEnd).toHaveBeenCalledWith({ id: 'run-1' })
    const init = fetcher.mock.calls[0]![1]!
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'Bearer secret',
    )
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('reconnects with Last-Event-ID and drops replayed entries', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(respond(200, log(1), log(2)))
      .mockResolvedValueOnce(
        respond(200, log(2), log(3), 'event: end\ndata: {}\n\n'),
      )
    const stream = start(fetcher as unknown as typeof fetch)
    await vi.waitFor(() => expect(stream.state.value).toBe('ended'))
    expect(stream.entries.value.map((item) => item.seq)).toEqual([1, 2, 3])
    const second = fetcher.mock.calls[1]![1] as RequestInit
    expect((second.headers as Record<string, string>)['Last-Event-ID']).toBe(
      '2',
    )
    const first = fetcher.mock.calls[0]![1] as RequestInit
    expect(first.headers).not.toHaveProperty('Last-Event-ID')
  })

  it('reconnects after a failed connection', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(respond(502))
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce(respond(200, log(1), 'event: end\ndata: {}\n\n'))
    const stream = start(fetcher as unknown as typeof fetch)
    await vi.waitFor(() => expect(stream.state.value).toBe('ended'))
    expect(fetcher).toHaveBeenCalledTimes(3)
    expect(stream.entries.value).toHaveLength(1)
  })

  it('stops on a refused stream instead of retrying', async () => {
    const fetcher = vi.fn(async () => respond(403))
    const stream = start(fetcher as unknown as typeof fetch)
    await settle()
    expect(stream.state.value).toBe('failed')
    expect(stream.error.value).toContain('403')
    expect(parseStreamError(stream.error.value)).toEqual({
      kind: 'refused',
      status: 403,
    })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('renews the token and reconnects once after a 401', async () => {
    let token = 'old'
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(respond(401))
      .mockResolvedValueOnce(respond(200, log(1), 'event: end\ndata: {}\n\n'))
    const onUnauthorized = vi.fn(async () => {
      token = 'new'
      return true
    })
    const stream = start(fetcher as unknown as typeof fetch, {
      bearer: () => token,
      onUnauthorized,
    })
    await vi.waitFor(() => expect(stream.state.value).toBe('ended'))
    expect(onUnauthorized).toHaveBeenCalledWith('old')
    const sent = (call: number) =>
      (
        (fetcher.mock.calls[call]![1] as RequestInit).headers as Record<
          string,
          string
        >
      ).Authorization
    expect(sent(0)).toBe('Bearer old')
    expect(sent(1)).toBe('Bearer new')
  })

  it('fails when a renewed token is refused too, and again when the session recovers', async () => {
    const recovered = ref(0)
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(respond(401))
      .mockResolvedValueOnce(respond(401))
      .mockResolvedValueOnce(respond(200, log(1), 'event: end\ndata: {}\n\n'))
    const onUnauthorized = vi.fn(async () => true)
    const stream = start(fetcher as unknown as typeof fetch, {
      onUnauthorized,
      resumeOn: () => recovered.value,
    })
    await vi.waitFor(() => expect(stream.state.value).toBe('failed'))
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
    expect(fetcher).toHaveBeenCalledTimes(2)
    recovered.value++
    await vi.waitFor(() => expect(stream.state.value).toBe('ended'))
    expect(stream.entries.value).toHaveLength(1)
  })

  it('connects again when the token was replaced while the 401 was being answered', async () => {
    let token = 'old'
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(respond(401))
      .mockResolvedValueOnce(respond(200, log(1), 'event: end\ndata: {}\n\n'))
    const stream = start(fetcher as unknown as typeof fetch, {
      bearer: () => token,
      onUnauthorized: async () => {
        token = 'new'
        return false
      },
    })
    await vi.waitFor(() => expect(stream.state.value).toBe('ended'))
    const sent = (call: number) =>
      (
        (fetcher.mock.calls[call]![1] as RequestInit).headers as Record<
          string,
          string
        >
      ).Authorization
    expect(sent(0)).toBe('Bearer old')
    expect(sent(1)).toBe('Bearer new')
  })

  it('fails a 401 the session cannot renew', async () => {
    const fetcher = vi.fn(async () => respond(401))
    const stream = start(fetcher as unknown as typeof fetch, {
      onUnauthorized: async () => false,
    })
    await settle()
    expect(stream.state.value).toBe('failed')
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('stores the progress each step reports', async () => {
    const progress = { done: 320, total: 513, message: 'records', at: 'now' }
    const fetcher = vi.fn(async () =>
      respond(
        200,
        `event: progress\ndata: ${JSON.stringify({ stepId: 'geometry', progress })}\n\n`,
        `event: progress\ndata: ${JSON.stringify({ stepId: 'write', progress })}\n\n`,
        'event: end\ndata: {}\n\n',
      ),
    )
    const stream = start(fetcher as unknown as typeof fetch)
    await settle()
    expect(stream.progress.value.geometry).toEqual(progress)
    expect(stream.progress.value.write).toEqual(progress)
  })

  it('keeps the progress of each item of a forEach step apart', async () => {
    const report = (item: number | undefined, done: number) =>
      `event: progress\ndata: ${JSON.stringify({ stepId: 'feed', ...(item === undefined ? {} : { item }), progress: { done, at: 'now' } })}\n\n`
    const fetcher = vi.fn(async () =>
      respond(
        200,
        report(0, 1),
        report(1, 2),
        report(0, 3),
        report(undefined, 9),
        'event: end\ndata: {}\n\n',
      ),
    )
    const stream = start(fetcher as unknown as typeof fetch)
    await settle()
    expect(stepProgress(stream.progress.value, 'feed', 0)?.done).toBe(3)
    expect(stepProgress(stream.progress.value, 'feed', 1)?.done).toBe(2)
    expect(stepProgress(stream.progress.value, 'feed')?.done).toBe(9)
    expect(Object.keys(stream.progress.value).sort()).toEqual([
      'feed',
      'feed#0',
      'feed#1',
    ])
  })

  it('passes step events on and ignores malformed data', async () => {
    const onStep = vi.fn()
    const fetcher = vi.fn(async () =>
      respond(
        200,
        'event: log\ndata: {broken\n\n',
        'event: step\ndata: {"stepId":"write","status":"running","attempts":1}\n\n',
        'event: end\ndata: {}\n\n',
      ),
    )
    const stream = start(fetcher as unknown as typeof fetch, { onStep })
    await settle()
    expect(onStep).toHaveBeenCalledWith({
      stepId: 'write',
      status: 'running',
      attempts: 1,
    })
    expect(stream.entries.value).toEqual([])
  })

  it('keeps only the newest entries and counts the rest', async () => {
    const fetcher = vi.fn(async () =>
      respond(200, log(1), log(2), log(3), 'event: end\ndata: {}\n\n'),
    )
    const stream = start(fetcher as unknown as typeof fetch, { maxEntries: 2 })
    await settle()
    expect(stream.entries.value.map((item) => item.seq)).toEqual([2, 3])
    expect(stream.dropped.value).toBe(1)
  })

  it('resumes after the last entry when connected again', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(respond(200, log(1), 'event: end\ndata: {}\n\n'))
      .mockResolvedValueOnce(respond(200, log(2), 'event: end\ndata: {}\n\n'))
    const stream = start(fetcher as unknown as typeof fetch)
    await vi.waitFor(() => expect(stream.state.value).toBe('ended'))
    stream.connect()
    await vi.waitFor(() => expect(stream.entries.value).toHaveLength(2))
    const second = fetcher.mock.calls[1]![1] as RequestInit
    expect((second.headers as Record<string, string>)['Last-Event-ID']).toBe(
      '1',
    )
  })
  it('keeps the latest progress of each step', async () => {
    const report = (stepId: string, done: number) =>
      `event: progress\ndata: ${JSON.stringify({ stepId, progress: { done, at: `2026-11-22T12:00:0${done}Z` } })}\n\n`
    const fetcher = vi.fn(async () =>
      respond(
        200,
        report('geometry', 1),
        report('fetch', 2),
        report('geometry', 3),
        'event: end\ndata: {}\n\n',
      ),
    )
    const stream = start(fetcher as unknown as typeof fetch)
    await settle()
    expect(Object.keys(stream.progress.value).sort()).toEqual([
      'fetch',
      'geometry',
    ])
    expect(stepProgress(stream.progress.value, 'geometry')?.done).toBe(3)
    expect(stepProgress(stream.progress.value, 'fetch')?.done).toBe(2)
    expect(stepProgress(stream.progress.value, 'geo')).toBeUndefined()
  })

  describe('with a silent connection', () => {
    // A body that stays open; the test writes into it.
    function open() {
      const encoder = new TextEncoder()
      let controller!: ReadableStreamDefaultController<Uint8Array>
      const stream = new ReadableStream<Uint8Array>({
        start(started) {
          controller = started
        },
      })
      return {
        stream,
        send: (text: string) => controller.enqueue(encoder.encode(text)),
      }
    }

    afterEach(() => vi.useRealTimers())

    it('reconnects with Last-Event-ID once the heartbeats stop', async () => {
      vi.useFakeTimers()
      const first = open()
      const fetcher = vi
        .fn()
        .mockResolvedValueOnce(new Response(first.stream, { status: 200 }))
        .mockResolvedValueOnce(respond(200, log(2), 'event: end\ndata: {}\n\n'))
      const stream = start(fetcher as unknown as typeof fetch, {
        stallAfter: 1000,
      })
      await vi.advanceTimersByTimeAsync(0)
      first.send(log(1))
      await vi.advanceTimersByTimeAsync(900)
      first.send(': heartbeat\n\n')
      await vi.advanceTimersByTimeAsync(900)
      expect(fetcher).toHaveBeenCalledTimes(1)
      expect(stream.state.value).toBe('live')

      await vi.advanceTimersByTimeAsync(200)
      await vi.advanceTimersByTimeAsync(10)
      expect(stream.state.value).toBe('ended')
      expect(fetcher).toHaveBeenCalledTimes(2)
      const second = fetcher.mock.calls[1]![1] as RequestInit
      expect((second.headers as Record<string, string>)['Last-Event-ID']).toBe(
        '1',
      )
      expect(stream.entries.value.map((item) => item.seq)).toEqual([1, 2])
    })

    it('drops a connection that never answers', async () => {
      vi.useFakeTimers()
      const fetcher = vi
        .fn()
        .mockImplementationOnce(
          (_url: string, init: RequestInit) =>
            new Promise((_resolve, reject) =>
              init.signal?.addEventListener('abort', () =>
                reject(new DOMException('aborted', 'AbortError')),
              ),
            ),
        )
        .mockResolvedValueOnce(respond(200, 'event: end\ndata: {}\n\n'))
      const stream = start(fetcher as unknown as typeof fetch, {
        stallAfter: 1000,
      })
      await vi.advanceTimersByTimeAsync(1100)
      await vi.advanceTimersByTimeAsync(10)
      expect(fetcher).toHaveBeenCalledTimes(2)
      expect(stream.state.value).toBe('ended')
    })
  })
})

describe('the errors the stream keeps', () => {
  it('reads a code, and shows any other message as it is', () => {
    expect(parseStreamError('refused:403')).toEqual({
      kind: 'refused',
      status: 403,
    })
    expect(parseStreamError('answered:502')).toEqual({
      kind: 'answered',
      status: 502,
    })
    expect(parseStreamError('quiet')).toEqual({ kind: 'quiet' })
    expect(parseStreamError('Failed to fetch')).toEqual({
      kind: 'message',
      message: 'Failed to fetch',
    })
  })
})
