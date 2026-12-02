import type { ConfigIssue } from './errors.ts'
import { integrityField, urlField } from './fields.ts'
import { isElementTag } from '../element-tag.ts'
import type { RawConfig, TrustedStorePin } from './types.ts'

const storeId =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const storeVersion = /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/
const maxScripts = 5
const key = 'trustedStoreWidgets'
const cdnKey = 'trustedStoreCdnUrl'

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

/** Whether `url` is a file of the version `id`/`version` on the store's CDN: `…/<id>/<version>/…`. */
function isFileOf(url: string, cdn: string, id: string, version: string) {
  const parsed = new URL(url)
  if (parsed.origin !== cdn) return false
  const segments = parsed.pathname.split('/')
  return segments.some(
    (segment, index) =>
      segment.toLowerCase() === id.toLowerCase() &&
      segments[index + 1] === version &&
      segments.slice(index + 2).join('') !== '',
  )
}

function pinOf(
  tag: string,
  value: unknown,
  issues: ConfigIssue[],
  origin: { requireHttps: boolean },
  cdn: string,
): TrustedStorePin | undefined {
  const at = `${key}.${tag}`
  const before = issues.length
  if (!isElementTag(tag)) {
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
  pinned.forEach((script, index) => {
    if (!isFileOf(script.url, cdn, id as string, version as string)) {
      issues.push({
        key: `${at}.scripts[${index}].url`,
        problem: `must be a file of ${id as string}/${version as string} on ${cdn}`,
      })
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
 * The versions of the trusted store widgets this environment's store holds, by element tag, each
 * file on the store's CDN (`trustedStoreCdnUrl`, required with them) under its own uuid and
 * version. Which widgets are trusted is the console's registration; the environment only says where
 * its store keeps the reviewed version, since every store gives a component an id of its own.
 */
export function trustedStoreWidgetsField(
  input: RawConfig,
  issues: ConfigIssue[],
  origin: { requireHttps: boolean },
): Record<string, TrustedStorePin> | undefined {
  const given = objectOf(input.trustedStoreWidgets, issues)
  if (!given) return undefined
  const cdn = urlField(input.trustedStoreCdnUrl, cdnKey, issues, origin)
  if (!cdn) return undefined
  const pins = Object.entries(given).flatMap(([tag, value]) => {
    const pin = pinOf(tag, value, issues, origin, cdn)
    return pin ? [[tag, pin] as const] : []
  })
  return pins.length > 0 ? Object.fromEntries(pins) : undefined
}
