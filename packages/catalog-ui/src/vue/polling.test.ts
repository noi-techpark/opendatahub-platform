import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { usePolling } from './polling.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('usePolling', () => {
  it('loads at once and again one interval after each answer', async () => {
    const load = vi.fn(async () => 'x')
    const scope = effectScope()
    const polling = scope.run(() => usePolling(load, 1000))!
    await vi.advanceTimersByTimeAsync(0)
    expect(load).toHaveBeenCalledTimes(1)
    expect(polling.data.value).toBe('x')
    await vi.advanceTimersByTimeAsync(1000)
    expect(load).toHaveBeenCalledTimes(2)
    scope.stop()
  })

  it('keeps what failed and stops asking once the scope ends', async () => {
    const failure = new Error('down')
    const load = vi.fn(async () => {
      throw failure
    })
    const scope = effectScope()
    const polling = scope.run(() => usePolling(load, 1000))!
    await vi.advanceTimersByTimeAsync(0)
    expect(polling.error.value).toBe(failure)
    scope.stop()
    await vi.advanceTimersByTimeAsync(5000)
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('pauses while the tab is hidden and loads when it shows again after an interval', async () => {
    const load = vi.fn(async () => 'x')
    const scope = effectScope()
    scope.run(() => usePolling(load, 1000))
    await vi.advanceTimersByTimeAsync(0)
    const visibility = vi.spyOn(document, 'visibilityState', 'get')
    visibility.mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(5000)
    expect(load).toHaveBeenCalledTimes(1)
    visibility.mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(0)
    expect(load).toHaveBeenCalledTimes(2)
    scope.stop()
    visibility.mockRestore()
  })
})
