import { describe, expect, it } from 'vitest'
import {
  formatAgo,
  formatCompact,
  formatCount,
  formatLongDate,
  formatPercent,
  formatTime,
} from './intl.ts'

const march31 = Date.UTC(2027, 2, 31)

describe('the formats of a language', () => {
  it('group a count as the language does', () => {
    expect(formatCount('en', 31200)).toBe('31,200')
    expect(formatCount('de', 31200)).toBe('31.200')
  })

  it('abbreviate a large figure, and write a percentage with the language’s own symbol spacing', () => {
    expect(formatCompact('en', 184000)).toBe('184K')
    expect(formatPercent('en', 0.62)).toBe('62%')
    expect(formatPercent('de', 0.996)).toMatch(/^99,6\s%$/)
  })

  it('write a past moment relative to now', () => {
    expect(formatAgo('en', -1, 'day')).toBe('yesterday')
    expect(formatAgo('en', -3, 'minute')).toMatch(/3 min/)
  })

  it('write a date and a time in UTC, whatever zone the browser is in', () => {
    expect(formatLongDate('en', march31)).toBe('March 31, 2027')
    expect(formatLongDate('de', march31)).toBe('31. März 2027')
    expect(formatTime('en', Date.UTC(2026, 11, 8, 4, 10))).toBe('04:10')
  })
})
