import type { ActiveFilter } from 'opendatahub-vue-design'
import { useUrlState } from 'opendatahub-vue-design/url-state/vue'
import {
  accessOfDistribution,
  distinctProviders,
  distinctValues,
  distributionCounts,
  filterDistributions,
  noLicense,
  orderDistributions,
  pageWindow,
  type DistributionAccess,
  type DistributionFacet,
  type DistributionFilters,
  type DistributionSummary,
} from '@opendatahub/catalog-ui'
import {
  lifecycleValues,
  natureValues,
  standardNameValues,
} from '@opendatahub/api'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch, type Ref } from 'vue'
import { useRouter } from 'vue-router'
import { datasetUrl } from '../views/dataset.url.ts'
import { useContentLanguage } from './use-content-language.ts'
import { useLabels } from './use-labels.ts'

type ListFacet = Exclude<DistributionFacet, 'media'>

const listFacets = [
  'standard',
  'nature',
  'lifecycle',
  'provider',
  'license',
] as const satisfies readonly ListFacet[]

/**
 * The search, filters, order and page of a dataset's table of distributions: read from the URL and
 * applied in the browser over every distribution of the dataset. Any change but the page starts again
 * at page 1.
 */
export function useDistributionTable(
  all: Ref<DistributionSummary[]>,
  /** Whether the choice between open and on request is offered; a link that asks for it otherwise is ignored. */
  accessOffered: Ref<boolean>,
) {
  const { t } = useMessages()
  const { lang } = useContentLanguage()
  const labels = useLabels()
  const url = useUrlState(datasetUrl, { router: useRouter() })
  const state = url.state

  const access = computed(() =>
    accessOffered.value ? state.value.access : undefined,
  )
  // A link that names a choice the page does not offer is cleaned, so the address says what the page shows.
  watch(
    [accessOffered, () => state.value.access],
    ([offered, asked]) => {
      if (!offered && asked) {
        url.set({ access: undefined }, { history: 'replace' })
        url.flush()
      }
    },
    { immediate: true },
  )

  const filters = computed<DistributionFilters>(() => {
    const { q, media, ...rest } = state.value
    return {
      q,
      media,
      access: access.value,
      standard: rest.standard,
      nature: rest.nature,
      lifecycle: rest.lifecycle,
      provider: rest.provider,
      license: rest.license,
    }
  })

  const matching = computed(() =>
    orderDistributions(
      filterDistributions(all.value, filters.value, lang.value),
      state.value.sort,
      lang.value,
    ),
  )
  const window = computed(() =>
    pageWindow(matching.value.length, state.value.page, state.value.pagesize),
  )
  const rows = computed(() =>
    matching.value.slice(window.value.start, window.value.end),
  )
  const counts = computed(() =>
    distributionCounts(all.value, filters.value, lang.value),
  )
  const accessCounts = computed(() => ({
    all: all.value.length,
    open: all.value.filter((item) => accessOfDistribution(item) === 'open')
      .length,
    closed: all.value.filter((item) => accessOfDistribution(item) === 'closed')
      .length,
  }))
  const providers = computed(() => distinctProviders(all.value, lang.value))
  const available = computed(() => {
    const present = (facet: DistributionFacet) =>
      new Set(distinctValues(all.value, facet))
    const inOrder = (order: readonly string[], facet: DistributionFacet) => {
      const seen = present(facet)
      return order.filter((value) => seen.has(value))
    }
    const licenses = distinctValues(all.value, 'license', lang.value)
    return {
      standard: inOrder(standardNameValues, 'standard'),
      media: distinctValues(all.value, 'media', lang.value),
      nature: inOrder(natureValues, 'nature'),
      lifecycle: inOrder(lifecycleValues, 'lifecycle'),
      license: [
        ...licenses.filter((license) => license !== noLicense),
        ...licenses.filter((license) => license === noLicense),
      ],
    }
  })

  const draft = ref(state.value.q)
  watch(draft, (value) => {
    if (value.trim() !== state.value.q) change({ q: value })
  })
  watch(
    () => state.value.q,
    (q) => {
      if (q !== draft.value.trim()) draft.value = q
    },
  )

  function change(patch: Partial<typeof state.value>) {
    url.set({ ...patch, page: 1 })
  }

  function push(patch: Partial<typeof state.value>) {
    url.set({ ...patch, page: 1 }, { history: 'push' })
  }

  function toggle(facet: ListFacet, value: string, on: boolean) {
    const current: string[] = state.value[facet]
    const next = on
      ? [...new Set([...current, value])]
      : current.filter((item) => item !== value)
    push({ [facet]: next })
  }

  const chipLabel = {
    standard: labels.standard,
    nature: labels.nature,
    lifecycle: labels.lifecycle,
    provider: (value: string) =>
      providers.value.find((provider) => provider.key === value)?.name ?? value,
    license: labels.license,
  } satisfies Record<ListFacet, (value: string) => string>

  const chips = computed<ActiveFilter[]>(() => {
    const { q, media } = state.value
    return [
      ...(q
        ? [
            {
              id: 'q',
              label: t('discovery.dataset.table.chips.search', { value: q }),
            },
          ]
        : []),
      ...listFacets.flatMap((facet) =>
        state.value[facet].map((value) => ({
          id: `${facet}:${value}`,
          label: t(`discovery.dataset.table.chips.${facet}`, {
            value: chipLabel[facet](value),
          }),
        })),
      ),
      ...(access.value
        ? [
            {
              id: 'access',
              label: t('discovery.dataset.table.chips.access', {
                value: t(`discovery.dataset.table.access.${access.value}`),
              }),
            },
          ]
        : []),
      ...(media
        ? [
            {
              id: 'media',
              label: t('discovery.dataset.table.chips.media', { value: media }),
            },
          ]
        : []),
    ]
  })

  function remove(id: string) {
    if (id === 'q') push({ q: '' })
    else if (id === 'access') push({ access: undefined })
    else if (id === 'media') push({ media: '' })
    else {
      const [facet, ...rest] = id.split(':')
      toggle(facet as ListFacet, rest.join(':'), false)
    }
  }

  function clear() {
    push({
      q: '',
      media: '',
      access: undefined,
      standard: [],
      nature: [],
      lifecycle: [],
      provider: [],
      license: [],
    })
  }

  return {
    state,
    access,
    accessOffered,
    draft,
    matching,
    rows,
    window,
    counts,
    accessCounts,
    providers,
    available,
    chips,
    overflow: url.overflow,
    toggle,
    remove,
    clear,
    setMedia: (media: string) => push({ media }),
    setAccess: (access: DistributionAccess | undefined) => push({ access }),
    setSort: (sort: typeof state.value.sort) => push({ sort }),
    setPageSize: (pagesize: number) => push({ pagesize }),
    setPage: (page: number) => url.set({ page }, { history: 'push' }),
  }
}
