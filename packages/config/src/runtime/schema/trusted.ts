import type { ConfigIssue } from './errors.ts'
import { integrityField, urlField } from './fields.ts'
import type { RawConfig, TrustedStorePin } from './types.ts'

const elementTag = /^[a-z][a-z0-9._]*-[a-z0-9._-]*$/
const storeId =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const storeVersion = /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/
const maxScripts = 5
const key = 'trustedStoreWidgets'

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function objectOf(value: unknown, issues: ConfigIssue[]) {
  if (isObject(value)) return value
  if (typeof value !== 'string' || value.trim() === '') return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(value)
  } catch {
    issues.push({ key, problem: 'is not valid JSON' })
    return undefined
  }
  if (isObject(parsed)) return parsed
  issues.push({ key, problem: 'must be a JSON object keyed by element tag' })
  return undefined
}

function pinOf(
  tag: string,
  value: unknown,
  issues: ConfigIssue[],
  origin: { requireHttps: boolean },
): TrustedStorePin | undefined {
  const at = `${key}.${tag}`
  const before = issues.length
  if (!elementTag.test(tag)) {
    issues.push({ key: at, problem: 'is not a custom element tag' })
  }
  if (!isObject(value)) {
    issues.push({ key: at, problem: 'must be { id, version, scripts }' })
    return undefined
  }
  const { id, version, scripts } = value
  if (typeof id !== 'string' || !storeId.test(id)) {
    issues.push({ key: `${at}.id`, problem: 'is not a store uuid' })
  }
  if (typeof version !== 'string' || !storeVersion.test(version)) {
    issues.push({ key: `${at}.version`, problem: 'is not a store version tag' })
  }
  if (
    !Array.isArray(scripts) ||
    scripts.length === 0 ||
    scripts.length > maxScripts
  ) {
    issues.push({
      key: `${at}.scripts`,
      problem: `must list 1 to ${maxScripts} scripts`,
    })
    return undefined
  }
  const pinned = scripts.map((script: unknown, index) => {
    const entry = isObject(script) ? script : {}
    return {
      url: urlField(entry.url, `${at}.scripts[${index}].url`, issues, {
        ...origin,
        allowPath: true,
      }),
      integrity: integrityField(
        entry.integrity,
        `${at}.scripts[${index}].integrity`,
        issues,
      ),
    }
  })
  if (issues.length > before) return undefined
  return {
    id: (id as string).toLowerCase(),
    version: version as string,
    scripts: pinned,
  }
}

/**
 * The versions of the trusted store widgets this environment's store holds, by element tag. Which
 * widgets are trusted is the console's registration; the environment only says where its store
 * keeps the reviewed version, since every store gives a component an id of its own.
 */
export function trustedStoreWidgetsField(
  input: RawConfig,
  issues: ConfigIssue[],
  origin: { requireHttps: boolean },
): Record<string, TrustedStorePin> | undefined {
  const given = objectOf(input.trustedStoreWidgets, issues)
  if (!given) return undefined
  const pins = Object.entries(given).flatMap(([tag, value]) => {
    const pin = pinOf(tag, value, issues, origin)
    return pin ? [[tag, pin] as const] : []
  })
  return pins.length > 0 ? Object.fromEntries(pins) : undefined
}
