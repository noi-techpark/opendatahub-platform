import { onScopeDispose, ref, watch, type Ref } from 'vue'

/** How long typing rests before a search is asked of the server, in milliseconds; as the URL state waits. */
export const typingPause = 300

/** The value of `source` once it has rested for `delay` milliseconds, for a search asked of the server while a person types. */
export function useDebounced<T>(
  source: Ref<T>,
  delay: number,
): Readonly<Ref<T>> {
  const settled = ref(source.value) as Ref<T>
  let timer: ReturnType<typeof setTimeout> | undefined
  watch(source, (value) => {
    clearTimeout(timer)
    timer = setTimeout(() => (settled.value = value), delay)
  })
  onScopeDispose(() => clearTimeout(timer))
  return settled
}
