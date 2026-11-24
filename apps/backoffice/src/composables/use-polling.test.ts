import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick } from 'vue'
import { usePolling } from './use-polling.ts'

let visibility: DocumentVisibilityState = 'visible'

function setVisibility(value: DocumentVisibilityState) {
  visibility = value
  document.dispatchEvent(new Event('visibilitychange'))
}

async function flush() {
  await vi.advanceTimersByTimeAsync(0)
  await nextTick()
}

describe('polling lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    visibility = 'visible'
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(
      () => visibility,
    )
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('loads at once, then every interval after each answer', async () => {
    const load = vi.fn(async () => load.mock.calls.length)
    const scope = effectScope()
    const polling = scope.run(() => usePolling(load, 20_000))!
    await flush()
    expect(load).toHaveBeenCalledTimes(1)
    expect(polling.data.value).toBe(1)
    expect(polling.updatedAt.value).toBe(Date.now())
    await vi.advanceTimersByTimeAsync(19_999)
    expect(load).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(load).toHaveBeenCalledTimes(2)
    expect(polling.data.value).toBe(2)
    scope.stop()
  })

  it('pauses while the tab is hidden and catches up when shown', async () => {
    const load = vi.fn(async () => 'ok')
    const scope = effectScope()
    scope.run(() => usePolling(load, 20_000))
    await flush()
    setVisibility('hidden')
    await vi.advanceTimersByTimeAsync(60_000)
    expect(load).toHaveBeenCalledTimes(1)
    setVisibility('visible')
    await flush()
    expect(load).toHaveBeenCalledTimes(2)
    scope.stop()
  })

  it('waits out the rest of the interval when shown again early', async () => {
    const load = vi.fn(async () => 'ok')
    const scope = effectScope()
    scope.run(() => usePolling(load, 20_000))
    await flush()
    setVisibility('hidden')
    await vi.advanceTimersByTimeAsync(5_000)
    setVisibility('visible')
    await vi.advanceTimersByTimeAsync(14_999)
    expect(load).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(load).toHaveBeenCalledTimes(2)
    scope.stop()
  })

  it('reports a failed load and keeps polling', async () => {
    const load = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('503 Service Unavailable'))
      .mockResolvedValue('ok')
    const scope = effectScope()
    const polling = scope.run(() => usePolling(load, 20_000))!
    await flush()
    expect(polling.error.value).toBe('503 Service Unavailable')
    await vi.advanceTimersByTimeAsync(20_000)
    expect(polling.error.value).toBe('')
    expect(polling.data.value).toBe('ok')
    scope.stop()
  })

  it('stops the timer and aborts the request in flight when disposed', async () => {
    let signal: AbortSignal | undefined
    const load = vi.fn(
      (given: AbortSignal) =>
        new Promise<string>((resolve) => {
          signal = given
          setTimeout(() => resolve('late'), 1_000)
        }),
    )
    const scope = effectScope()
    const polling = scope.run(() => usePolling(load, 20_000))!
    await flush()
    scope.stop()
    expect(signal?.aborted).toBe(true)
    await vi.advanceTimersByTimeAsync(100_000)
    expect(load).toHaveBeenCalledTimes(1)
    expect(polling.loading.value).toBe(false)
    setVisibility('visible')
    await flush()
    expect(load).toHaveBeenCalledTimes(1)
  })
})
