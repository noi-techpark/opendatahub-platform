import { watch } from 'vue'
import { readableRef, useSessionState } from '@opendatahub/auth/vue'
import type { Resource } from '../core/index.ts'

function refsOf<T>(resource: Resource<T>) {
  return {
    data: readableRef(resource.data),
    status: readableRef(resource.status),
    error: readableRef(resource.error),
    ready: readableRef(resource.ready),
    load: resource.load,
  }
}

const bound = new WeakMap<object, ReturnType<typeof refsOf>>()

/** Refs onto a resource of the identity; it is read once the user is signed in. */
export function useResource<T>(resource: Resource<T>) {
  const { signedIn } = useSessionState()
  watch(
    signedIn,
    (isSignedIn) => {
      if (isSignedIn && resource.status.get() === 'idle') void resource.load()
    },
    { immediate: true },
  )
  let refs = bound.get(resource)
  if (!refs) {
    refs = refsOf(resource)
    bound.set(resource, refs)
  }
  return refs as ReturnType<typeof refsOf<T>>
}
