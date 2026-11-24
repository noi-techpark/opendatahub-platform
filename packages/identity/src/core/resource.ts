import { createState, derived } from '@opendatahub/auth'

export type ResourceStatus = 'idle' | 'loading' | 'ready' | 'error'

/**
 * One thing IAM says about the signed-in user, read on request and dropped when the user goes.
 * Nothing is read from the Keycloak token, so a change reaches an open session after IAM's cache
 * delay.
 */
export function createResource<T>(read: () => Promise<T>) {
  const data = createState<T | null>(null)
  const status = createState<ResourceStatus>('idle')
  const error = createState<Error | null>(null)
  let generation = 0
  let inflight: Promise<void> | undefined
  let requested = false

  function load(): Promise<void> {
    requested = true
    if (inflight) return inflight
    const mine = generation
    status.set('loading')
    inflight = read()
      .then((loaded) => {
        if (mine !== generation) return
        data.set(loaded)
        error.set(null)
        status.set('ready')
      })
      .catch((failure: unknown) => {
        if (mine !== generation) return
        error.set(
          failure instanceof Error ? failure : new Error(String(failure)),
        )
        status.set('error')
      })
      .finally(() => {
        if (mine === generation) inflight = undefined
      })
    return inflight
  }

  /** Forgets what was read, and any read still running, but remembers that it was asked for. */
  function invalidate(): void {
    generation++
    inflight = undefined
    data.set(null)
    error.set(null)
    status.set('idle')
  }

  function reset(): void {
    invalidate()
    requested = false
  }

  /** The user changed under an open page: forget the old answer and read the new one. */
  function reload(): Promise<void> {
    invalidate()
    return requested ? load() : Promise.resolve()
  }

  return {
    data,
    status,
    error,
    ready: derived(status, (current) => current === 'ready'),
    load,
    reload,
    invalidate,
    reset,
  }
}

export type Resource<T> = ReturnType<typeof createResource<T>>
