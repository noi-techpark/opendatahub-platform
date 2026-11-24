import { computed, shallowRef, type Ref } from 'vue'
import type { Readable } from '../core/index.ts'

/**
 * A Vue ref that follows a framework-free value. It listens for as long as the value lives, which
 * for the session is the life of the app.
 */
export function readableRef<T>(source: Readable<T>): Readonly<Ref<T>> {
  const inner = shallowRef(source.get())
  source.subscribe((value) => {
    inner.value = value
  })
  return computed(() => inner.value)
}
