import { onScopeDispose, ref, shallowRef, type Ref } from 'vue'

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
): Polling<T> {
  const data = shallowRef<T>()
  const error = shallowRef<unknown>()
  const loading = ref(false)
  const updatedAt = ref<number>()
  let timer: ReturnType<typeof setTimeout> | undefined
  let controller: AbortController | undefined
  let stopped = false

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
    } catch (failure) {
      if (current.signal.aborted) return
      error.value = failure
    } finally {
      if (controller === current) {
        loading.value = false
        controller = undefined
        schedule(interval)
      }
    }
  }

  function onVisibility() {
    if (hidden()) return clear()
    const age =
      updatedAt.value === undefined ? interval : Date.now() - updatedAt.value
    if (!controller) schedule(interval - age)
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
