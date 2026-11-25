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
