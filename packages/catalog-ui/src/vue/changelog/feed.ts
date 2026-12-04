import type { CatalogClient } from '@opendatahub/api'
import {
  onBeforeUnmount,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import {
  readChangelog,
  type ChangelogFilters,
} from '../../core/changelog/index.ts'
import type { ChangelogEntry } from '../../core/types.ts'

/**
 * The newest `limit` entries for the filters, read again whenever the client, the filters or the
 * limit change; an older read still on its way is dropped. Without vue-query, for the console widget
 * and the changelog element, which keep no cache of their own.
 */
export function useChangelogFeed(
  client: MaybeRefOrGetter<CatalogClient | undefined>,
  filters: MaybeRefOrGetter<ChangelogFilters>,
  limit: MaybeRefOrGetter<number>,
) {
  const entries = shallowRef<ChangelogEntry[]>([])
  const state = ref<'loading' | 'ready' | 'error'>('loading')
  let reading: AbortController | undefined

  async function load() {
    reading?.abort()
    const current = toValue(client)
    if (!current) return
    const request = new AbortController()
    reading = request
    state.value = 'loading'
    try {
      const page = await readChangelog(
        current,
        toValue(filters),
        { number: 1, size: toValue(limit) },
        request.signal,
      )
      if (request.signal.aborted) return
      entries.value = page.items
      state.value = 'ready'
    } catch {
      if (!request.signal.aborted) state.value = 'error'
    }
  }

  // Each source is compared on its own, the filters by their content, so options that are rebuilt
  // equal read nothing again.
  watch(
    [
      () => toValue(client),
      () => JSON.stringify(toValue(filters)),
      () => toValue(limit),
    ],
    () => void load(),
    { immediate: true },
  )
  onBeforeUnmount(() => reading?.abort())

  return { entries, state, reload: load }
}
