import { describe, expect, it } from 'vitest'
import { changelogPrefilters } from './changelog.ts'

describe('changelogPrefilters', () => {
  it('keeps the known subjects, kinds and severities of the stored options', () => {
    expect(
      changelogPrefilters({
        subjects: ['collection:parking-stations', 'app:console', 7],
        kinds: ['removal', 'gossip'],
        severities: ['breaking', ''],
        limit: '3',
      }),
    ).toEqual({
      filters: {
        subjects: ['collection:parking-stations'],
        kinds: ['removal'],
        severities: ['breaking'],
      },
      limit: 3,
    })
  })

  it('shows five entries of everything when nothing is set', () => {
    expect(changelogPrefilters({ limit: 'many' })).toEqual({
      filters: { subjects: [], kinds: [], severities: [] },
      limit: 5,
    })
  })
})
