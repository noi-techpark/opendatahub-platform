import type { ConfigIssue } from './errors.ts'
import { blockedStoreWidgetsField } from './blocked.ts'
import { urlField } from './fields.ts'
import type { Environment, RawConfig, StoreWidgets } from './types.ts'
import { hasComponentOrigins } from '../store-frame.ts'

const switches = ['off', 'on'] as const
const isolations = ['frame', 'dom'] as const

/** The path of the widget host page in the console image; nginx serves it there and nowhere else. */
export const widgetHostPath = '/widget-host'

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined

function choice<T extends string>(
  value: unknown,
  key: string,
  allowed: readonly T[],
  fallback: T,
  issues: ConfigIssue[],
): T {
  const given = text(value)
  if (given === undefined) return fallback
  const known = allowed.find((candidate) => candidate === given)
  if (!known) {
    issues.push({
      key,
      problem: `"${given}" is not one of ${allowed.join(', ')}`,
    })
    return fallback
  }
  return known
}

function originsField(
  value: unknown,
  issues: ConfigIssue[],
  requireHttps: boolean,
): string[] {
  const listed = (text(value) ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
  if (listed.length === 0) {
    issues.push({
      key: 'storeWidgetOrigins',
      problem:
        'required while store widgets are on: the origins their scripts may come from',
    })
    return []
  }
  const origins = listed.map((entry) =>
    urlField(entry, 'storeWidgetOrigins', issues, { requireHttps }),
  )
  return [...new Set(origins.filter(Boolean))]
}

const wildcardHost = /^(https?:\/\/)\*\./i

/**
 * The host page, `<origin>/widget-host`, or `<scheme>://*.<base host>/widget-host` for an origin per
 * store component (`hasComponentOrigins`). The wildcard is taken out for the validation and put
 * back.
 */
function hostField(
  value: unknown,
  issues: ConfigIssue[],
  requireHttps: boolean,
): string {
  const given = text(value)
  const perComponent = given !== undefined && wildcardHost.test(given)
  const host = urlField(
    perComponent ? given.replace('*.', '') : value,
    'storeWidgetHost',
    issues,
    { requireHttps, allowPath: true },
  )
  if (host && new URL(host).pathname !== widgetHostPath) {
    issues.push({
      key: 'storeWidgetHost',
      problem: `"${host}" must end in ${widgetHostPath}, where the console image serves the widget host`,
    })
    return ''
  }
  if (host && perComponent && !new URL(host).hostname.includes('.')) {
    issues.push({
      key: 'storeWidgetHost',
      problem: `"${given}" needs a base host name of its own under the wildcard, such as *.widgets.example.com`,
    })
    return ''
  }
  return host && perComponent ? host.replace('://', '://*.') : host
}

// The sandbox gives a frame without its origin an opaque one, but a frame on the console's own
// origin can still be navigated to by the widget, and a frame that keeps its origin needs one no
// other component shares. Every deployed environment therefore gives each component an origin
// under a host name that is neither the console's nor under it (docs/adr/0001); only local may
// share one host, or the console's.
function hostOriginIssue(
  hostUrl: string,
  consoleUrl: string,
  environment: Environment | undefined,
): ConfigIssue | undefined {
  if ((environment ?? 'local') === 'local' || !hostUrl || !consoleUrl) {
    return undefined
  }
  if (!hasComponentOrigins(hostUrl)) {
    return {
      key: 'storeWidgetHost',
      problem:
        'must give every store component an origin of its own outside the local environment: https://*.<host name>/widget-host',
    }
  }
  const base = new URL(hostUrl.replace('*.', '')).hostname
  const console = new URL(consoleUrl).hostname
  if (base !== console && !base.endsWith(`.${console}`)) return undefined
  return {
    key: 'storeWidgetHost',
    problem:
      "must be under a host name other than the console's, and not under the console's, outside the local environment",
  }
}

/**
 * The widgets of the webcomponent store (docs/adr/0001): absent unless switched on, and then every
 * companion setting is required. `dom` runs store scripts in the console's own page and is
 * allowed in the local environment only.
 */
export function storeWidgetsField(
  input: RawConfig,
  issues: ConfigIssue[],
  environment: Environment | undefined,
  consoleUrl: string,
): StoreWidgets | undefined {
  const state = choice(
    input.storeWidgets,
    'storeWidgets',
    switches,
    'off',
    issues,
  )
  if (state === 'off') return undefined
  const requireHttps = environment !== undefined && environment !== 'local'
  const origins = originsField(input.storeWidgetOrigins, issues, requireHttps)
  const apiUrl = urlField(input.storeApiUrl, 'storeApiUrl', issues, {
    requireHttps,
    allowPath: true,
  })
  const hostUrl = hostField(input.storeWidgetHost, issues, requireHttps)
  const storeUrl = urlField(input.storeUrl, 'storeUrl', issues, {
    requireHttps,
    allowPath: true,
  })
  const isolation = choice(
    input.storeWidgetIsolation,
    'storeWidgetIsolation',
    isolations,
    'frame',
    issues,
  )
  if (isolation === 'dom' && (environment ?? 'local') !== 'local') {
    issues.push({
      key: 'storeWidgetIsolation',
      problem:
        '"dom" runs store scripts in the console page and is allowed in the local environment only',
    })
  }
  const hostIssue = hostOriginIssue(hostUrl, consoleUrl, environment)
  if (hostIssue) issues.push(hostIssue)
  const blocked = blockedStoreWidgetsField(input.storeWidgetsBlocked, issues)
  return { origins, apiUrl, hostUrl, storeUrl, isolation, blocked }
}
