import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'

function sameList(a: readonly unknown[], b: readonly unknown[]) {
  return JSON.stringify(a.slice(0, -1)) === JSON.stringify(b.slice(0, -1))
}

/**
 * `placeholderData` that keeps the page on screen while the next one loads, but only inside one
 * list: the last element of a paged query key is the page, the rest names the list, so a changed
 * filter starts clear instead of showing another filter's rows.
 */
export function keepWithinList(key: () => readonly unknown[]) {
  return <T>(
    previous: T | undefined,
    previousQuery: { queryKey: readonly unknown[] } | undefined,
  ): T | undefined =>
    previous !== undefined &&
    previousQuery !== undefined &&
    sameList(previousQuery.queryKey, key())
      ? previous
      : undefined
}

/**
 * The page a list shows: the one the URL names, or the last one when the URL names a page beyond
 * it. The URL is left as it is (ADR 0002: not rewritten on load); a later change of page writes
 * normally. `last` is undefined until the answer for the page asked for is in; the last page
 * seen is kept until the URL names another page or `identity`, what names the list, changes.
 */
export function useShownPage(options: {
  page: MaybeRefOrGetter<number>
  last: MaybeRefOrGetter<number | undefined>
  identity?: MaybeRefOrGetter<unknown>
}) {
  const known = ref<number>()
  // Sync, so no value of `last` goes by unseen whatever order the other watchers run in.
  watch(
    () => toValue(options.last),
    (last) => {
      if (last !== undefined) known.value = last
    },
    { immediate: true, flush: 'sync' },
  )
  watch(
    [
      () => toValue(options.page),
      () => JSON.stringify(toValue(options.identity)),
    ],
    () => {
      known.value = toValue(options.last)
    },
  )
  return computed(() => {
    const page = toValue(options.page)
    const last = toValue(options.last) ?? known.value
    return last !== undefined && page > last ? last : page
  })
}
