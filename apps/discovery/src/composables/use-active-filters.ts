import type { ActiveFilter } from 'opendatahub-vue-design'
import { facetKeys, shapeBounds, type FacetKey } from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useLabels } from './use-labels.ts'
import type { useSearchState } from './use-search-state.ts'

type Search = ReturnType<typeof useSearchState>

const edges = (bounds: number[]) =>
  bounds.map((edge) => edge.toFixed(2)).join(', ')

/** The chips under the search box, one per active filter, and the way to take each one off. */
export function useActiveFilters(search: Search) {
  const { t } = useMessages()
  const labels = useLabels()

  const facetLabel: Record<FacetKey, (value: string) => string> = {
    category: labels.category,
    standard: labels.standard,
    nature: labels.nature,
    lifecycle: (value) =>
      t('discovery.search.chips.lifecycle', { value: labels.lifecycle(value) }),
    license: (value) => value,
  }

  const chips = computed<ActiveFilter[]>(() => {
    const { state } = search
    const list: ActiveFilter[] = []
    for (const key of facetKeys) {
      for (const value of state.value.facets[key]) {
        list.push({ id: `${key}:${value}`, label: facetLabel[key](value) })
      }
    }
    if (state.value.closed !== undefined) {
      list.push({
        id: 'closed',
        label: state.value.closed
          ? t('discovery.access.closed')
          : t('discovery.access.open'),
      })
    }
    if (state.value.geospatial !== undefined) {
      const value = state.value.geospatial
        ? t('discovery.search.geospatial.yes')
        : t('discovery.search.geospatial.no')
      list.push({
        id: 'geospatial',
        label: t('discovery.search.chips.geospatial', { value }),
      })
    }
    if (state.value.from || state.value.to) {
      list.push({
        id: 'coverage',
        label: t('discovery.search.chips.coverage', {
          range: `${state.value.from || '…'} – ${state.value.to || '…'}`,
        }),
      })
    }
    const shape = state.value.shape && shapeBounds(state.value.shape)
    if (shape) {
      list.push({
        id: 'area',
        label: t('discovery.search.chips.area', { bounds: edges(shape) }),
      })
    }
    if (state.value.bbox) {
      list.push({
        id: 'bbox',
        label: t('discovery.search.chips.bbox', {
          bounds: edges(state.value.bbox),
        }),
      })
    }
    return list
  })

  function remove(id: string) {
    const [kind = '', ...rest] = id.split(':')
    const value = rest.join(':')
    if ((facetKeys as readonly string[]).includes(kind)) {
      return search.toggle(kind as FacetKey, value, false)
    }
    if (kind === 'closed') return search.setClosed(undefined)
    if (kind === 'geospatial') return search.setGeospatial(undefined)
    if (kind === 'coverage') return search.setCoverage('', '')
    if (kind === 'area') return search.setShape(undefined)
    if (kind === 'bbox') return search.setBbox(undefined)
  }

  return { chips, remove }
}
