import { providerKey, providerName } from './providers.ts'
import type {
  DistributionProvider,
  DistributionSummary,
  Language,
  Lifecycle,
  Nature,
  ProviderRef,
} from './types.ts'
import { labelIn } from './text.ts'

/** The `license` value that stands for a provider with no license. */
export const noLicense = 'none'

export const distributionPageSizes = [10, 20, 50] as const
/** Whether a distribution needs a request for access: any of its providers is closed. */
export const distributionAccessValues = ['open', 'closed'] as const
export type DistributionAccess = (typeof distributionAccessValues)[number]

export const distributionSorts = ['title', 'provider'] as const
export type DistributionSort = (typeof distributionSorts)[number]

export const distributionFacets = [
  'standard',
  'media',
  'nature',
  'lifecycle',
  'provider',
  'license',
] as const
export type DistributionFacet = (typeof distributionFacets)[number]

/** The filters a person has set over a dataset's distributions. */
export interface DistributionFilters {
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
  access?: DistributionAccess
}

export const emptyDistributionFilters: DistributionFilters = {
  q: '',
  standard: [],
  media: '',
  nature: [],
  lifecycle: [],
  provider: [],
  license: [],
}

export type DistributionCounts = Record<DistributionFacet, Map<string, number>>

/** The provider entries a summary lists; an older catalog sends none. */
export function providersOf(distribution: {
  providers?: DistributionProvider[]
}): DistributionProvider[] {
  return distribution.providers ?? []
}

/** The key of an entry's provider, or none when the entry names no provider. */
const keyOf = (entry: DistributionProvider) =>
  entry.provider ? providerKey(entry.provider) : undefined

export const licenseOf = (entry: Pick<DistributionProvider, 'license'>) =>
  entry.license || noLicense

function valuesOf(
  distribution: DistributionSummary,
  facet: DistributionFacet,
): string[] {
  switch (facet) {
    case 'standard':
      return [distribution.standard.name]
    case 'media':
      return [distribution.mediaType]
    case 'nature':
      return [distribution.nature]
    case 'lifecycle':
      return [distribution.lifecycle]
    case 'provider':
      return providersOf(distribution)
        .map(keyOf)
        .filter((key): key is string => key !== undefined)
    case 'license':
      return providersOf(distribution).map(licenseOf)
  }
}

function selectedOf(filters: DistributionFilters, facet: DistributionFacet) {
  const value = filters[facet]
  if (typeof value === 'string') return value ? [value] : []
  return value as string[]
}

/** What a distribution says about access; one that is no longer served says nothing, as in a dataset's access level. */
export const accessOfDistribution = (
  distribution: Pick<DistributionSummary, 'closed' | 'lifecycle'>,
): DistributionAccess | undefined => {
  if (distribution.lifecycle === 'retired') return undefined
  return distribution.closed ? 'closed' : 'open'
}

function matchesText(
  distribution: DistributionSummary,
  q: string,
  lang: Language,
) {
  const needle = q.trim().toLowerCase()
  if (!needle) return true
  return [
    labelIn(distribution.title, lang),
    distribution.id,
    ...providersOf(distribution).flatMap((entry) => [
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
  distribution: DistributionSummary,
  keys: string[],
  licenses: string[],
) {
  if (!keys.length && !licenses.length) return true
  return providersOf(distribution).some(
    (entry) =>
      (!keys.length || keys.includes(keyOf(entry) ?? '')) &&
      (!licenses.length || licenses.includes(licenseOf(entry))),
  )
}

function matches(
  distribution: DistributionSummary,
  filters: DistributionFilters,
  lang: Language,
  skip?: DistributionFacet,
) {
  if (!matchesText(distribution, filters.q, lang)) return false
  if (filters.access && accessOfDistribution(distribution) !== filters.access) {
    return false
  }
  const plain = distributionFacets.every((facet) => {
    const selected = selectedOf(filters, facet)
    if (facet === 'provider' || facet === 'license') return true
    if (facet === skip || selected.length === 0) return true
    return valuesOf(distribution, facet).some((value) =>
      selected.includes(value),
    )
  })
  return (
    plain &&
    entryMatches(
      distribution,
      skip === 'provider' ? [] : filters.provider,
      skip === 'license' ? [] : filters.license,
    )
  )
}

export function filterDistributions(
  all: DistributionSummary[],
  filters: DistributionFilters,
  lang: Language,
) {
  return all.filter((distribution) => matches(distribution, filters, lang))
}

/**
 * How many distributions each value of each facet would show with every other filter kept, so a count
 * never promises an empty result. A value of a selected facet is counted as if its own facet were open.
 */
export function distributionCounts(
  all: DistributionSummary[],
  filters: DistributionFilters,
  lang: Language,
): DistributionCounts {
  const counts = Object.fromEntries(
    distributionFacets.map((facet) => [facet, new Map<string, number>()]),
  ) as DistributionCounts
  for (const facet of distributionFacets) {
    for (const distribution of all) {
      if (!matches(distribution, filters, lang, facet)) continue
      for (const value of countedValues(distribution, facet, filters)) {
        counts[facet].set(value, (counts[facet].get(value) ?? 0) + 1)
      }
    }
  }
  return counts
}

/** The values a distribution counts for; a provider or a license counts only through an entry the other of the two admits. */
function countedValues(
  distribution: DistributionSummary,
  facet: DistributionFacet,
  filters: DistributionFilters,
) {
  if (facet !== 'provider' && facet !== 'license') {
    return new Set(valuesOf(distribution, facet))
  }
  const other = facet === 'provider' ? filters.license : filters.provider
  const entries = providersOf(distribution).filter(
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

/** Every value of a facet the dataset's distributions have, sorted. */
export function distinctValues(
  all: DistributionSummary[],
  facet: DistributionFacet,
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

/** The distinct named providers over all distributions, for a filter that lists them. */
export function distinctProviders(
  all: DistributionSummary[],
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

/** The first named provider of a distribution, for a sort or a one-line cell. */
export const firstProvider = (distribution: {
  providers?: DistributionProvider[]
}): ProviderRef | undefined =>
  providersOf(distribution).find((entry) => entry.provider)?.provider

const nameOrEmpty = (ref: ProviderRef | undefined) =>
  ref ? providerName(ref) : ''

const titleOf = (distribution: DistributionSummary, lang: Language) =>
  labelIn(distribution.title, lang) ?? distribution.id

export function orderDistributions(
  rows: DistributionSummary[],
  sort: DistributionSort,
  lang: Language,
) {
  const byTitle = (a: DistributionSummary, b: DistributionSummary) =>
    titleOf(a, lang).localeCompare(titleOf(b, lang), lang) ||
    a.id.localeCompare(b.id)
  const compare: Record<
    DistributionSort,
    (a: DistributionSummary, b: DistributionSummary) => number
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
