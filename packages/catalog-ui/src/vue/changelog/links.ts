import { inject, provide, type InjectionKey } from 'vue'
import {
  changelogEntryPath,
  changelogListPath,
  subjectPath,
  type ChangelogFilters,
} from '../../core/changelog/index.ts'
import { isProfileUrl } from '../../core/profile-url.ts'
import type { ChangelogSubject } from '../../core/types.ts'

/** Where the changelog components link to: an entry, a subject, the filtered list. */
export interface ChangelogLinks {
  entry(id: string): string
  /** Undefined for a subject with no page, which is named without a link. */
  subject(subject: ChangelogSubject): string | undefined
  list(filters: Partial<ChangelogFilters>): string
}

/**
 * Links into discovery under `discovery`, its origin, or relative to the root inside discovery itself
 * (`''`), where the router opens them in place. A data service links to its documentation when
 * that is an https address; any other is named without a link.
 */
export function discoveryLinks(discovery: string): ChangelogLinks {
  const base = discovery.replace(/\/$/, '')
  return {
    entry: (id) => `${base}${changelogEntryPath(id)}`,
    subject: (subject) => {
      if (subject.type === 'data-service') {
        return subject.url && isProfileUrl(subject.url, ['https'])
          ? subject.url
          : undefined
      }
      const path = subjectPath(subject)
      return path && subject.name !== undefined ? `${base}${path}` : undefined
    },
    list: (filters) => `${base}${changelogListPath(filters)}`,
  }
}

const linksKey: InjectionKey<ChangelogLinks> = Symbol(
  'opendatahub-changelog-links',
)

/** Sets the links of every changelog component below; without it they link inside discovery. */
export function provideChangelogLinks(links: ChangelogLinks) {
  provide(linksKey, links)
}

export function useChangelogLinks(): ChangelogLinks {
  return inject(linksKey, () => discoveryLinks(''), true)
}
