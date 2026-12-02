import type { ConfigIssue } from './errors.ts'
import { storeId, storeVersion } from './store-ids.ts'
import type { BlockedStoreWidget } from './types.ts'

const key = 'storeWidgetsBlocked'
const maxReason = 200
const fields = new Set(['id', 'version', 'reason'])

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function listOf(value: unknown, issues: ConfigIssue[]): unknown[] {
  if (Array.isArray(value)) return value
  if (typeof value !== 'string' || value.trim() === '') return []
  let parsed: unknown
  try {
    parsed = JSON.parse(value)
  } catch {
    issues.push({ key, problem: 'is not valid JSON' })
    return []
  }
  if (Array.isArray(parsed)) return parsed
  issues.push({
    key,
    problem: 'must be a JSON list of { id, version?, reason? }',
  })
  return []
}

function entryOf(
  value: unknown,
  at: string,
  issues: ConfigIssue[],
): BlockedStoreWidget | undefined {
  if (!isObject(value)) {
    issues.push({ key: at, problem: 'must be { id, version?, reason? }' })
    return undefined
  }
  const before = issues.length
  const unknown = Object.keys(value).filter((name) => !fields.has(name))
  if (unknown.length > 0) {
    issues.push({ key: at, problem: `has unknown ${unknown.join(', ')}` })
  }
  const { id, version, reason } = value
  if (typeof id !== 'string' || !storeId.test(id)) {
    issues.push({ key: `${at}.id`, problem: 'is not a store uuid' })
  }
  if (
    version !== undefined &&
    (typeof version !== 'string' || !storeVersion.test(version))
  ) {
    issues.push({ key: `${at}.version`, problem: 'is not a store version tag' })
  }
  const text = typeof reason === 'string' ? reason.trim() : undefined
  if (
    reason !== undefined &&
    (text === undefined || text === '' || text.length > maxReason)
  ) {
    issues.push({
      key: `${at}.reason`,
      problem: `must be text of 1 to ${maxReason} characters`,
    })
  }
  if (issues.length > before) return undefined
  return {
    id: (id as string).toLowerCase(),
    ...(version !== undefined ? { version: version as string } : {}),
    ...(text ? { reason: text } : {}),
  }
}

/**
 * The store widgets an operator blocked in this console (docs/adr/0002): a whole component by its
 * uuid, or one version of it, each with an optional reason shown in its place.
 */
export function blockedStoreWidgetsField(
  value: unknown,
  issues: ConfigIssue[],
): BlockedStoreWidget[] {
  return listOf(value, issues).flatMap((entry, index) => {
    const blocked = entryOf(entry, `${key}[${index}]`, issues)
    return blocked ? [blocked] : []
  })
}
