import type { Provider } from './types.ts'
import { accessRequestUrl } from './url.ts'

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

/** Where a person asks for access to a closed provider's data, when it says so. */
export function accessRequestFor(
  provider: Pick<Provider, 'closed' | 'accessRequest'>,
): AccessRequest | undefined {
  const href = accessRequestUrl(provider.accessRequest)
  if (!provider.closed || !href) return undefined
  if (href.startsWith('mailto:')) {
    const address = href.slice('mailto:'.length).split('?')[0]!
    return { href, target: decodeURIComponent(address), kind: 'email' }
  }
  return { href, target: hostOf(href), kind: 'web' }
}

/** Where one request goes and which closed providers it is for: several providers may share a link. */
export interface AccessTarget extends AccessRequest {
  providers: string[]
}

export interface AccessPlan {
  /** The closed providers, each name once, in the order the distributions list them. */
  providers: string[]
  /** The places to send a request, one per distinct link, in the order the providers list them. */
  targets: AccessTarget[]
  /** The closed providers whose data cannot be asked for anywhere, because they gave no usable link. */
  withoutTarget: string[]
}

/**
 * Who decides, and where requests for access to these distributions go. `provider` narrows the plan to
 * one closed provider, for a link that asks for that provider's data only.
 */
export function accessPlanOf(
  distributions: { providers?: Provider[] }[],
  provider?: string,
): AccessPlan {
  const closed = distributions
    .flatMap((distribution) => distribution.providers ?? [])
    .filter(
      (entry) =>
        entry.closed &&
        (provider === undefined || entry.name.trim() === provider),
    )
  const providers = unique(closed.map((entry) => entry.name.trim()))
  const targets: AccessTarget[] = []
  const reached = new Set<string>()
  for (const entry of closed) {
    const request = accessRequestFor(entry)
    if (!request) continue
    const name = entry.name.trim()
    const known = targets.find((target) => target.href === request.href)
    if (!known) targets.push({ ...request, providers: [name] })
    else if (!known.providers.includes(name)) known.providers.push(name)
    reached.add(name)
  }
  return {
    providers,
    targets,
    withoutTarget: providers.filter((name) => !reached.has(name)),
  }
}

const unique = <T>(items: T[]) => [...new Set(items)]

/** What a closed provider's licence is: written down, not stated, or given together with the access. */
export type LicenseState = 'given' | 'with-access' | 'none'

export function licenseStateOf(
  provider: Pick<Provider, 'license' | 'closed'>,
): LicenseState {
  if (provider.license) return 'given'
  return provider.closed ? 'with-access' : 'none'
}

/** The page of the request step of a distribution, or of a dataset on request throughout; one provider narrows it. */
export function accessRequestPath(
  scope: 'distribution' | 'dataset',
  id: string,
  provider?: string,
) {
  const base = `/${scope === 'dataset' ? 'datasets' : 'distributions'}/${encodeURIComponent(id)}/request`
  return provider ? `${base}?provider=${encodeURIComponent(provider)}` : base
}

export function providerLicenses(providers: Pick<Provider, 'license'>[]) {
  return [
    ...new Set(
      providers
        .map((provider) => provider.license)
        .filter((license): license is string => Boolean(license)),
    ),
  ]
}

/** The names that fit in a short line, and how many are left out. */
export function summarize(names: string[], max = 3) {
  return { shown: names.slice(0, max), more: Math.max(0, names.length - max) }
}
