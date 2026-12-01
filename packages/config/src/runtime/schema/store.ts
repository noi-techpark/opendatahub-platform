import type { ConfigIssue } from './errors.ts'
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

/**
 * The widgets of the webcomponent store (docs/adr/0001): absent unless switched on, and then every
 * companion setting is required. `dom` runs store scripts in the console's own page and is
 * refused in production.
 */
export function storeWidgetsField(
  input: RawConfig,
  issues: ConfigIssue[],
  environment: Environment | undefined,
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
  if (isolation === 'dom' && environment === 'prod') {
    issues.push({
      key: 'storeWidgetIsolation',
      problem:
        '"dom" runs store scripts in the console page and is refused in production',
    })
  }
  return { origins, apiUrl, hostUrl, storeUrl, isolation }
}
