import type { ConfigIssue } from './errors.ts'
import { blockedStoreWidgetsField } from './blocked.ts'
import { urlField } from './fields.ts'
import type { Environment, RawConfig, StoreWidgets } from './types.ts'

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

function hostField(
  value: unknown,
  issues: ConfigIssue[],
  requireHttps: boolean,
): string {
  const host = urlField(value, 'storeWidgetHost', issues, {
    requireHttps,
    allowPath: true,
  })
  if (host && new URL(host).pathname !== widgetHostPath) {
    issues.push({
      key: 'storeWidgetHost',
      problem: `"${host}" must end in ${widgetHostPath}, where the console image serves the widget host`,
    })
    return ''
  }
  return host
}

// The sandbox gives the frame an opaque origin, but a frame of the console's own origin can still
// be navigated to by the widget; every deployed environment puts the host on an origin of its own
// (docs/adr/0001), only local shares the console's.
function hostOriginIssue(
  hostUrl: string,
  consoleUrl: string,
  environment: Environment | undefined,
): ConfigIssue | undefined {
  if ((environment ?? 'local') === 'local' || !hostUrl || !consoleUrl) {
    return undefined
  }
  if (new URL(hostUrl).origin !== new URL(consoleUrl).origin) return undefined
  return {
    key: 'storeWidgetHost',
    problem:
      "must be on an origin other than the console's outside the local environment, a host name of its own",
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
