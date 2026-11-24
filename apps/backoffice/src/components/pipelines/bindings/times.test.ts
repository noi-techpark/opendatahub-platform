import { describe, expect, it } from 'vitest'
import { formatWhen, relativeTime } from './times.ts'

describe('times', () => {
  const now = Date.parse('2026-11-22T12:00:00Z')

  it('says how far away a time is, in the language asked for', () => {
    expect(relativeTime('2026-11-22T12:15:00Z', 'en', now)).toBe('in 15 min.')
    expect(relativeTime('2026-11-22T09:00:00Z', 'en', now)).toBe('3 hr. ago')
    expect(relativeTime('2026-11-22T12:00:10Z', 'en', now)).toBe('now')
    expect(relativeTime('2026-11-22T12:15:00Z', 'de', now)).toBe('in 15 Min.')
    expect(relativeTime(undefined, 'en', now)).toBe('')
  })

  it('writes a moment in UTC in the language asked for', () => {
    expect(formatWhen('2026-11-22T12:15:00Z', 'en')).toContain('12:15')
    expect(formatWhen('2026-11-22T12:15:00Z', 'en')).toContain('UTC')
    expect(formatWhen('2026-11-22T12:15:00Z', 'it')).toContain('nov')
    expect(formatWhen(undefined, 'en')).toBe('')
    expect(formatWhen('not a date', 'en')).toBe('not a date')
  })
})
