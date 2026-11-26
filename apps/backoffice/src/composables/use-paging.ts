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
 * Takes a page beyond the last one, such as a stale link or a filter that left fewer pages, to
 * the last page with a replace. `last` is undefined until the page the URL names has loaded.
 */
export function useLastPageGuard(options: {
  page: MaybeRefOrGetter<number>
  last: MaybeRefOrGetter<number | undefined>
  goTo: (page: number) => void
}) {
  watch(
    [() => toValue(options.page), () => toValue(options.last)],
    ([page, last]) => {
      if (last !== undefined && page > last) options.goTo(last)
    },
    { immediate: true },
  )
}

/**
 * Numbered pages over an API that pages by cursor. The cursor of every page walked past is kept,
 * so any of them can be reopened; a link into the middle knows only its own page and the first,
 * and the pages before it are found by reading on from the nearest one known. A walk that the
 * filter outlived is dropped, and one that failed is reported in `walkError`.
 */
export function useCursorPages(options: {
  page: MaybeRefOrGetter<number>
  cursor: MaybeRefOrGetter<string>
  next: MaybeRefOrGetter<string | undefined>
  identity: MaybeRefOrGetter<unknown>
  readNext: (cursor: string) => Promise<string | undefined>
  go: (page: number, cursor: string) => void
}) {
  const known = ref<Record<number, string>>({ 1: '' })
  const walking = ref(false)
  const walkError = ref<Error | null>(null)
  const identity = () => JSON.stringify(toValue(options.identity))

  let seenIdentity = identity()
  watch(
    [
      identity,
      () => toValue(options.page),
      () => toValue(options.cursor),
      () => toValue(options.next),
    ],
    ([current, page, cursor, next]) => {
      const fresh = current !== seenIdentity
      const kept = fresh ? { 1: '' } : known.value
      if (fresh) walkError.value = null
      seenIdentity = current
      known.value = {
        ...kept,
        [page]: page === 1 ? '' : cursor,
        ...(next ? { [page + 1]: next } : {}),
      }
    },
    { immediate: true },
  )

  const pageCount = computed(() =>
    Math.max(...Object.keys(known.value).map(Number)),
  )

  // The page the walk reached: the target, or the last page there is when the list runs out first.
  async function cursorOf(target: number, live: () => boolean) {
    const behind = Object.keys(known.value)
      .map(Number)
      .filter((page) => page < target)
    let page = Math.max(...behind)
    let cursor = known.value[page]!
    while (page < target) {
      const next = await options.readNext(cursor)
      if (!live()) return undefined
      if (next === undefined) {
        known.value = Object.fromEntries(
          Object.entries(known.value).filter(([key]) => Number(key) <= page),
        )
        return { page, cursor }
      }
      page++
      cursor = next
      known.value = { ...known.value, [page]: cursor }
    }
    return { page, cursor }
  }

  let latest = 0

  async function select(target: number) {
    if (target === toValue(options.page)) return
    const ticket = ++latest
    walkError.value = null
    walking.value = false
    const cursor = known.value[target]
    if (cursor !== undefined) {
      options.go(target, cursor)
      return
    }
    walking.value = true
    const walkOf = identity()
    const live = () => ticket === latest && identity() === walkOf
    try {
      const reached = await cursorOf(target, live)
      if (reached && live()) options.go(reached.page, reached.cursor)
    } catch (error) {
      if (live())
        walkError.value =
          error instanceof Error ? error : new Error(String(error))
    } finally {
      if (ticket === latest) walking.value = false
    }
  }

  return { pageCount, select, walking, walkError }
}
