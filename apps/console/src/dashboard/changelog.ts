import {
  changelogKinds,
  changelogSeverities,
  parseSubjectKey,
  type ChangelogFilters,
  type ChangelogKind,
  type ChangelogSeverity,
} from '@opendatahub/catalog-ui'
import type { Options } from '@opendatahub/widgets/core'

const strings = (value: unknown) =>
  Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : []

const among =
  <T extends string>(values: readonly T[]) =>
  (value: string): value is T =>
    (values as readonly string[]).includes(value)

/**
 * The prefilters of a changelog widget from its stored options, whatever an older or edited
 * document holds: unknown subjects, kinds and severities are left out.
 */
export function changelogPrefilters(options: Options): {
  filters: ChangelogFilters
  limit: number
} {
  const limit = Number(options.limit)
  return {
    filters: {
      subjects: strings(options.subjects).filter(
        (key) => parseSubjectKey(key) !== undefined,
      ),
      kinds: strings(options.kinds).filter(
        among<ChangelogKind>(changelogKinds),
      ),
      severities: strings(options.severities).filter(
        among<ChangelogSeverity>(changelogSeverities),
      ),
    },
    limit: Number.isInteger(limit) && limit > 0 && limit <= 20 ? limit : 5,
  }
}
