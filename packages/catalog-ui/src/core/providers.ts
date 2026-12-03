import type { DistributionProvider, ProviderRef } from './types.ts'
import { accessRequestUrl } from './url.ts'

/**
 * How an organisation is told apart, and what the catalog's `provider` and `owner` filters take: a
 * registered provider by its id, a free-text one by its name, trimmed since a URL cannot carry padding.
 */
export const providerKey = (ref: ProviderRef) =>
  ref.id ?? (ref.name ?? '').trim()

/** What to call an organisation; every response carries its name. */
export const providerName = (ref: ProviderRef) => (ref.name ?? '').trim()

/** The discovery page of a registered provider; a free-text organisation has none. */
export const providerPath = (ref: ProviderRef) =>
  ref.id ? `/providers/${encodeURIComponent(ref.id)}` : undefined

/**
 * Who decides on an entry's data, as a request narrows to it: its provider's key, or the empty key for
 * an entry that names no provider (a free-text name is never empty once trimmed of what the URL drops).
 */
export const deciderKey = (entry: Pick<DistributionProvider, 'provider'>) =>
  entry.provider ? providerKey(entry.provider) : ''

/** An entry's technical provider when it adds something: one that is the provider itself says nothing new. */
export function technicalOf(
  entry: DistributionProvider,
): ProviderRef | undefined {
  const technical = entry.technicalProvider
  if (!technical) return undefined
  return entry.provider &&
    providerKey(technical) === providerKey(entry.provider)
    ? undefined
    : technical
}

export interface AccessRequest {
  href: string
  /** The address or the host the request goes to, for the person to read. */
  target: string
  kind: 'email' | 'web'
}

function hostOf(href: string) {
  try {
    return new URL(href).host
  } catch {
    return href
  }
}

/** Where a person asks for access to a closed entry's data, when it says so. */
export function accessRequestFor(
  entry: Pick<DistributionProvider, 'closed' | 'accessRequest'>,
): AccessRequest | undefined {
  const href = accessRequestUrl(entry.accessRequest)
  if (!entry.closed || !href) return undefined
  if (href.startsWith('mailto:')) {
    const address = href.slice('mailto:'.length).split('?')[0]!
    return { href, target: decodeURIComponent(address), kind: 'email' }
  }
  return { href, target: hostOf(href), kind: 'web' }
}

/** Who decides on closed data: the named providers, and whether some closed data names none. */
export interface Deciders {
  /** The named providers, each once, in the order the distributions list them. */
  providers: ProviderRef[]
  /** Whether a closed entry names no provider. */
  unnamed: boolean
}

/** Where one request goes and which closed entries it is for: several may share a link. */
export interface AccessTarget extends AccessRequest, Deciders {}

export interface AccessPlan extends Deciders {
  /** The places to send a request, one per distinct link, in the order the entries list them. */
  targets: AccessTarget[]
}

/** Whether a plan has anyone to ask. */
export const hasDeciders = (deciders: Deciders) =>
  deciders.unnamed || deciders.providers.length > 0

/**
 * Who decides, and where requests for access to these distributions go. `provider`, a `deciderKey`,
 * narrows the plan to one closed provider, or to the entries that name none, for a link that asks for
 * that data only.
 */
export function accessPlanOf(
  distributions: { providers?: DistributionProvider[] }[],
  provider?: string,
): AccessPlan {
  const closed = distributions
    .flatMap((distribution) => distribution.providers ?? [])
    .filter(
      (entry) =>
        entry.closed &&
        (provider === undefined || deciderKey(entry) === provider),
    )
  const plan: AccessPlan = { providers: [], unnamed: false, targets: [] }
  for (const entry of closed) {
    addDecider(plan, entry.provider)
    const request = accessRequestFor(entry)
    if (!request) continue
    let target = plan.targets.find((known) => known.href === request.href)
    if (!target) {
      target = { ...request, providers: [], unnamed: false }
      plan.targets.push(target)
    }
    addDecider(target, entry.provider)
  }
  return plan
}

function addDecider(deciders: Deciders, provider: ProviderRef | undefined) {
  if (!provider) {
    deciders.unnamed = true
    return
  }
  const key = providerKey(provider)
  if (!deciders.providers.some((known) => providerKey(known) === key)) {
    deciders.providers.push(provider)
  }
}

/** What a closed entry's licence is: written down, not stated, or given together with the access. */
export type LicenseState = 'given' | 'with-access' | 'none'

export function licenseStateOf(
  entry: Pick<DistributionProvider, 'license' | 'closed'>,
): LicenseState {
  if (entry.license) return 'given'
  return entry.closed ? 'with-access' : 'none'
}

/** The page of the request step of a distribution, or of a dataset on request throughout; a `deciderKey` narrows it. */
export function accessRequestPath(
  scope: 'distribution' | 'dataset',
  id: string,
  provider?: string,
) {
  const base = `/${scope === 'dataset' ? 'datasets' : 'distributions'}/${encodeURIComponent(id)}/request`
  return provider === undefined
    ? base
    : `${base}?provider=${encodeURIComponent(provider)}`
}

export function providerLicenses(
  entries: Pick<DistributionProvider, 'license'>[],
) {
  return [
    ...new Set(
      entries
        .map((entry) => entry.license)
        .filter((license): license is string => Boolean(license)),
    ),
  ]
}

/** The items that fit in a short line, and how many are left out. */
export function summarize<T>(items: T[], max = 3) {
  return { shown: items.slice(0, max), more: Math.max(0, items.length - max) }
}
