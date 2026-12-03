import { providerKey, providerName } from './providers.ts'
import type {
  DatasetProvider,
  DatasetSummary,
  Language,
  Lifecycle,
  Nature,
  ProviderRef,
} from './types.ts'
import { labelIn } from './text.ts'

/** The `license` value that stands for a provider with no license. */
export const noLicense = 'none'

export const datasetPageSizes = [10, 20, 50] as const
/** Whether a dataset needs a request for access: any of its providers is closed. */
export const datasetAccessValues = ['open', 'closed'] as const
export type DatasetAccess = (typeof datasetAccessValues)[number]

export const datasetSorts = ['title', 'provider'] as const
export type DatasetSort = (typeof datasetSorts)[number]

export const datasetFacets = [
  'standard',
  'media',
  'nature',
  'lifecycle',
  'provider',
  'license',
] as const
export type DatasetFacet = (typeof datasetFacets)[number]

/** The filters a person has set over a collection's datasets. */
export interface DatasetFilters {
  q: string
  standard: string[]
  /** One media type, or empty for any. */
  media: string
  nature: Nature[]
  lifecycle: Lifecycle[]
  /** Provider keys (`providerKey`): registered ids and free-text names. */
  provider: string[]
  /** SPDX ids or URIs as the providers wrote them, and `noLicense`. */
  license: string[]
  /** One access level, or unset for any. */
  access?: DatasetAccess
}

export const emptyDatasetFilters: DatasetFilters = {
  q: '',
  standard: [],
  media: '',
  nature: [],
  lifecycle: [],
  provider: [],
  license: [],
}

export type DatasetCounts = Record<DatasetFacet, Map<string, number>>

/** The provider entries a summary lists; an older catalog sends none. */
export function providersOf(dataset: {
  providers?: DatasetProvider[]
}): DatasetProvider[] {
  return dataset.providers ?? []
}

/** The key of an entry's provider, or none when the entry names no provider. */
const keyOf = (entry: DatasetProvider) =>
  entry.provider ? providerKey(entry.provider) : undefined

export const licenseOf = (entry: Pick<DatasetProvider, 'license'>) =>
  entry.license || noLicense

function valuesOf(dataset: DatasetSummary, facet: DatasetFacet): string[] {
  switch (facet) {
    case 'standard':
      return [dataset.standard.name]
    case 'media':
      return [dataset.mediaType]
    case 'nature':
      return [dataset.nature]
    case 'lifecycle':
      return [dataset.lifecycle]
    case 'provider':
      return providersOf(dataset)
        .map(keyOf)
        .filter((key): key is string => key !== undefined)
    case 'license':
      return providersOf(dataset).map(licenseOf)
  }
}

function selectedOf(filters: DatasetFilters, facet: DatasetFacet) {
  const value = filters[facet]
  if (typeof value === 'string') return value ? [value] : []
  return value as string[]
}

/** What a dataset says about access; one that is no longer served says nothing, as in a collection's access level. */
export const accessOfDataset = (
  dataset: Pick<DatasetSummary, 'closed' | 'lifecycle'>,
): DatasetAccess | undefined => {
  if (dataset.lifecycle === 'retired') return undefined
  return dataset.closed ? 'closed' : 'open'
}

function matchesText(dataset: DatasetSummary, q: string, lang: Language) {
  const needle = q.trim().toLowerCase()
  if (!needle) return true
  return [
    labelIn(dataset.title, lang),
    dataset.id,
    ...providersOf(dataset).flatMap((entry) => [
      entry.provider?.name,
      entry.technicalProvider?.name,
    ]),
  ].some((text) => text?.toLowerCase().includes(needle))
}

/**
 * A license belongs to its provider (ADR 0021), so a provider and a license that are both chosen must
 * be found on one provider entry, not on two different ones.
 */
function entryMatches(
  dataset: DatasetSummary,
  keys: string[],
  licenses: string[],
) {
  if (!keys.length && !licenses.length) return true
  return providersOf(dataset).some(
    (entry) =>
      (!keys.length || keys.includes(keyOf(entry) ?? '')) &&
      (!licenses.length || licenses.includes(licenseOf(entry))),
  )
}

function matches(
  dataset: DatasetSummary,
  filters: DatasetFilters,
  lang: Language,
  skip?: DatasetFacet,
) {
  if (!matchesText(dataset, filters.q, lang)) return false
  if (filters.access && accessOfDataset(dataset) !== filters.access) {
    return false
  }
  const plain = datasetFacets.every((facet) => {
    const selected = selectedOf(filters, facet)
    if (facet === 'provider' || facet === 'license') return true
    if (facet === skip || selected.length === 0) return true
    return valuesOf(dataset, facet).some((value) => selected.includes(value))
  })
  return (
    plain &&
    entryMatches(
      dataset,
      skip === 'provider' ? [] : filters.provider,
      skip === 'license' ? [] : filters.license,
    )
  )
}

export function filterDatasets(
  all: DatasetSummary[],
  filters: DatasetFilters,
  lang: Language,
) {
  return all.filter((dataset) => matches(dataset, filters, lang))
}

/**
 * How many datasets each value of each facet would show with every other filter kept, so a count
 * never promises an empty result. A value of a selected facet is counted as if its own facet were open.
 */
export function datasetCounts(
  all: DatasetSummary[],
  filters: DatasetFilters,
  lang: Language,
): DatasetCounts {
  const counts = Object.fromEntries(
    datasetFacets.map((facet) => [facet, new Map<string, number>()]),
  ) as DatasetCounts
  for (const facet of datasetFacets) {
    for (const dataset of all) {
      if (!matches(dataset, filters, lang, facet)) continue
      for (const value of countedValues(dataset, facet, filters)) {
        counts[facet].set(value, (counts[facet].get(value) ?? 0) + 1)
      }
    }
  }
  return counts
}

/** The values a dataset counts for; a provider or a license counts only through an entry the other of the two admits. */
function countedValues(
  dataset: DatasetSummary,
  facet: DatasetFacet,
  filters: DatasetFilters,
) {
  if (facet !== 'provider' && facet !== 'license') {
    return new Set(valuesOf(dataset, facet))
  }
  const other = facet === 'provider' ? filters.license : filters.provider
  const entries = providersOf(dataset).filter(
    (entry) =>
      !other.length ||
      other.includes(
        (facet === 'provider' ? licenseOf(entry) : keyOf(entry)) ?? '',
      ),
  )
  const values = entries.map((entry) =>
    facet === 'provider' ? keyOf(entry) : licenseOf(entry),
  )
  return new Set(values.filter((value): value is string => value !== undefined))
}

/** Every value of a facet the collection's datasets have, sorted. */
export function distinctValues(
  all: DatasetSummary[],
  facet: DatasetFacet,
  locale?: string,
) {
  const seen = new Set(all.flatMap((item) => valuesOf(item, facet)))
  return [...seen].sort((a, b) => a.localeCompare(b, locale))
}

export interface ProviderEntry {
  /** The value of the `provider` filter (`providerKey`). */
  key: string
  name: string
  closed: boolean
  /** The names of the technical providers it is served through. */
  technicalProviders: string[]
}

/** The distinct named providers over all datasets, for a filter that lists them. */
export function distinctProviders(
  all: DatasetSummary[],
  locale?: string,
): ProviderEntry[] {
  const byKey = new Map<string, ProviderEntry>()
  for (const entry of all.flatMap(providersOf)) {
    if (!entry.provider) continue
    const key = providerKey(entry.provider)
    const known = byKey.get(key) ?? {
      key,
      name: providerName(entry.provider),
      closed: false,
      technicalProviders: [],
    }
    known.closed ||= entry.closed
    const technical = entry.technicalProvider
      ? providerName(entry.technicalProvider)
      : ''
    if (technical && !known.technicalProviders.includes(technical)) {
      known.technicalProviders.push(technical)
    }
    byKey.set(key, known)
  }
  return [...byKey.values()].sort((a, b) =>
    a.name.localeCompare(b.name, locale),
  )
}

/** The first named provider of a dataset, for a sort or a one-line cell. */
export const firstProvider = (dataset: {
  providers?: DatasetProvider[]
}): ProviderRef | undefined =>
  providersOf(dataset).find((entry) => entry.provider)?.provider

const nameOrEmpty = (ref: ProviderRef | undefined) =>
  ref ? providerName(ref) : ''

const titleOf = (dataset: DatasetSummary, lang: Language) =>
  labelIn(dataset.title, lang) ?? dataset.id

export function orderDatasets(
  rows: DatasetSummary[],
  sort: DatasetSort,
  lang: Language,
) {
  const byTitle = (a: DatasetSummary, b: DatasetSummary) =>
    titleOf(a, lang).localeCompare(titleOf(b, lang), lang) ||
    a.id.localeCompare(b.id)
  const compare: Record<
    DatasetSort,
    (a: DatasetSummary, b: DatasetSummary) => number
  > = {
    title: byTitle,
    provider: (a, b) =>
      nameOrEmpty(firstProvider(a)).localeCompare(
        nameOrEmpty(firstProvider(b)),
        lang,
      ) || byTitle(a, b),
  }
  return [...rows].sort(compare[sort])
}

export interface PageWindow {
  /** The requested page, held within the pages there are. */
  page: number
  pageCount: number
  /** 1-based position of the first and last row on the page; 0 and 0 when there are none. */
  from: number
  to: number
  /** Slice bounds of the rows on the page. */
  start: number
  end: number
}

export function pageWindow(
  total: number,
  requested: number,
  size: number,
): PageWindow {
  const pageCount = Math.max(1, Math.ceil(total / size))
  const page = Math.min(Math.max(1, requested), pageCount)
  const start = (page - 1) * size
  const end = Math.min(start + size, total)
  return { page, pageCount, from: total ? start + 1 : 0, to: end, start, end }
}
