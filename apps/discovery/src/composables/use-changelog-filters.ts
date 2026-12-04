import { useUrlState } from 'opendatahub-vue-design/url-state/vue'
import {
  changelogUrl,
  type ChangelogFilters,
  type ChangelogKind,
  type ChangelogSeverity,
} from '@opendatahub/catalog-ui'
import { computed } from 'vue'
import { useRouter } from 'vue-router'

type Field = 'kind' | 'severity'

/** The filters and page of /changelog, held in the address. */
export function useChangelogFilters() {
  const url = useUrlState(changelogUrl, { router: useRouter() })
  const state = computed(() => url.state.value)

  const filters = computed<ChangelogFilters>(() => ({
    subjects: state.value.subject,
    kinds: state.value.kind,
    severities: state.value.severity,
  }))

  function toggle(field: Field, value: string, on: boolean) {
    const current: string[] = state.value[field]
    const next = on
      ? [...new Set([...current, value])]
      : current.filter((item) => item !== value)
    if (field === 'kind') {
      url.set({ kind: next as ChangelogKind[], page: 1 })
    } else url.set({ severity: next as ChangelogSeverity[], page: 1 })
  }

  const addSubject = (key: string) =>
    url.set({ subject: [...new Set([...state.value.subject, key])], page: 1 })
  const removeSubject = (key: string) =>
    url.set({
      subject: state.value.subject.filter((item) => item !== key),
      page: 1,
    })
  const clear = () => url.set({ subject: [], kind: [], severity: [], page: 1 })
  const setPage = (page: number) => url.set({ page })

  /** A page past the last, from an old link or a shrunk list, is replaced by the last one. */
  function keepWithin(pages: number) {
    if (pages > 0 && state.value.page > pages) {
      url.set({ page: pages }, { history: 'replace' })
      url.flush()
    }
  }

  return {
    state,
    filters,
    toggle,
    addSubject,
    removeSubject,
    clear,
    setPage,
    keepWithin,
  }
}
