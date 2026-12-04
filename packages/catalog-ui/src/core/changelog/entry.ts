import { changelogKindValues, changelogSeverityValues } from '@opendatahub/api'
import type {
  ChangelogEntry,
  ChangelogEntryAdmin,
  ChangelogState,
  LocalizedLabel,
} from '../types.ts'

export const changelogKinds = changelogKindValues
export const changelogSeverities = changelogSeverityValues

/** What the readers' views and the backoffice's preview both render: a public entry, or a draft of one. */
export type ShownEntry = Omit<ChangelogEntry, 'publishedAt'> & {
  publishedAt?: string
}

/**
 * When an entry takes effect, as the reader is told: a maintenance window with its start and end, or
 * one moment that is still ahead or already past. `urgent` marks what the views draw in the danger
 * colour: a breaking entry whose moment is ahead, or whose window has not ended.
 */
export type Effective =
  | { kind: 'window'; from: string; until: string; urgent: boolean }
  | { kind: 'ahead' | 'past'; at: string; urgent: boolean }

export function effectiveOf(
  entry: Pick<
    ShownEntry,
    'kind' | 'severity' | 'effectiveAt' | 'effectiveUntil'
  >,
  now: Date,
): Effective | undefined {
  if (!entry.effectiveAt) return undefined
  const breaking = entry.severity === 'breaking'
  if (entry.kind === 'maintenance' && entry.effectiveUntil) {
    return {
      kind: 'window',
      from: entry.effectiveAt,
      until: entry.effectiveUntil,
      urgent: breaking && new Date(entry.effectiveUntil) > now,
    }
  }
  const ahead = new Date(entry.effectiveAt) > now
  return {
    kind: ahead ? 'ahead' : 'past',
    at: entry.effectiveAt,
    urgent: breaking && ahead,
  }
}

/**
 * The state the catalog derives from `publishedAt`, for an entry being edited before it is saved;
 * a stored entry carries its `state`.
 */
export function stateOf(
  entry: Pick<ChangelogEntryAdmin, 'publishedAt'>,
  now: Date,
): ChangelogState {
  if (!entry.publishedAt) return 'draft'
  return new Date(entry.publishedAt) > now ? 'scheduled' : 'published'
}

/** A body in the chosen language, else in English, which the contract requires whenever there is a body. */
export function bodyIn(
  body: LocalizedLabel | undefined,
  lang: keyof LocalizedLabel,
) {
  if (!body) return undefined
  const chosen = body[lang]?.trim() ? body[lang] : undefined
  return chosen !== undefined
    ? { html: chosen, lang }
    : { html: body.en, lang: 'en' as const }
}

/**
 * The breaking entry that takes effect soonest among those still ahead, or whose maintenance window
 * has not ended, for the warning above a collection's page.
 */
export function upcomingBreaking<T extends ShownEntry>(
  entries: readonly T[],
  now: Date,
): T | undefined {
  const urgent = entries.filter((entry) => effectiveOf(entry, now)?.urgent)
  return urgent.reduce<T | undefined>(
    (soonest, entry) =>
      !soonest || new Date(entry.effectiveAt!) < new Date(soonest.effectiveAt!)
        ? entry
        : soonest,
    undefined,
  )
}
