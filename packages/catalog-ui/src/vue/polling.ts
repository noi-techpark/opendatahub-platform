import { onScopeDispose, ref, shallowRef, type Ref } from 'vue'

export interface PollingOptions {
  /** A failure that ends the polling: asking again would not change it. */
  giveUp?: (error: unknown) => boolean
  /** The longest wait between two attempts after failures; each failure doubles the wait. */
  maxInterval?: number
}

export interface Polling<T> {
  data: Ref<T | undefined>
  /** What the last load threw, `undefined` after a success. */
  error: Ref<unknown>
  loading: Ref<boolean>
  updatedAt: Ref<number | undefined>
  refresh: () => Promise<void>
  stop: () => void
}

/**
 * Loads now, then again `interval` ms after each answer. A hidden tab pauses the timer; showing
 * it again loads at once when the last answer is older than one interval. Disposing the scope
 * stops the timer and aborts a request in flight.
 */
export function usePolling<T>(
  load: (signal: AbortSignal) => Promise<T>,
  interval: number,
  options: PollingOptions = {},
): Polling<T> {
  const data = shallowRef<T>()
  const error = shallowRef<unknown>()
  const loading = ref(false)
  const updatedAt = ref<number>()
  let timer: ReturnType<typeof setTimeout> | undefined
  let controller: AbortController | undefined
  let stopped = false
  let failures = 0
  let gaveUp = false

  const hidden = () => document.visibilityState === 'hidden'

  function clear() {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
  }

  function schedule(delay: number) {
    clear()
    if (stopped || hidden()) return
    timer = setTimeout(() => void refresh(), Math.max(delay, 0))
  }

  function backoff() {
    const longest = options.maxInterval ?? interval * 15
    return Math.min(interval * 2 ** Math.min(failures, 10), longest)
  }

  async function refresh() {
    clear()
    controller?.abort()
    const current = new AbortController()
    controller = current
    loading.value = true
    try {
      const value = await load(current.signal)
      if (current.signal.aborted) return
      data.value = value
      updatedAt.value = Date.now()
      error.value = undefined
      failures = 0
      gaveUp = false
    } catch (failure) {
      if (current.signal.aborted) return
      error.value = failure
      failures++
      gaveUp = options.giveUp?.(failure) ?? false
    } finally {
      if (controller === current) {
        loading.value = false
        controller = undefined
        if (!gaveUp) schedule(backoff())
      }
    }
  }

  function onVisibility() {
    if (hidden()) return clear()
    const age =
      updatedAt.value === undefined ? interval : Date.now() - updatedAt.value
    if (!controller && !gaveUp) schedule(interval - age)
  }

  function stop() {
    stopped = true
    clear()
    controller?.abort()
    controller = undefined
    loading.value = false
    document.removeEventListener('visibilitychange', onVisibility)
  }

  document.addEventListener('visibilitychange', onVisibility)
  onScopeDispose(stop)
  void refresh()

  return { data, error, loading, updatedAt, refresh, stop }
}
