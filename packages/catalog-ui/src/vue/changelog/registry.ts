import type { CatalogClient } from '@opendatahub/api'
import type { Locale } from '@opendatahub/i18n'
import {
  onBeforeUnmount,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import {
  loadSubjectOptions,
  type SubjectRegistry,
} from '../../core/changelog/index.ts'
import type { ChangelogSubjectType } from '../../core/types.ts'

/**
 * The records of these types a changelog entry may name, read again when the language changes; an
 * older read still on its way is dropped. A type whose list failed is `unavailable`, so a picker
 * takes typed ids of it and the catalog decides on save.
 */
export function useSubjectRegistry(
  client: CatalogClient,
  types: readonly ChangelogSubjectType[],
  lang: MaybeRefOrGetter<Locale>,
) {
  const registry = shallowRef<SubjectRegistry>({
    options: [],
    unavailable: [],
  })
  const state = ref<'loading' | 'ready' | 'error'>('loading')
  let reading: AbortController | undefined

  async function load() {
    reading?.abort()
    const request = new AbortController()
    reading = request
    state.value = 'loading'
    try {
      registry.value = await loadSubjectOptions(
        client,
        types,
        toValue(lang),
        request.signal,
      )
      state.value = registry.value.unavailable.length ? 'error' : 'ready'
    } catch {
      if (request.signal.aborted) return
      registry.value = {
        options: registry.value.options,
        unavailable: [...types],
      }
      state.value = 'error'
    }
  }

  watch(
    () => toValue(lang),
    () => void load(),
    { immediate: true },
  )
  onBeforeUnmount(() => reading?.abort())

  return { registry, state, reload: load }
}
