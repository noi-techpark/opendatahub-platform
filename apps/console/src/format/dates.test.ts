import { describe, expect, it } from 'vitest'
import { addDays, daysBetween, formatDay, formatMonth } from './dates.ts'

describe('dates', () => {
  it('draws a day as dd.mm.yyyy and a month as mm.yyyy', () => {
    const date = new Date(2027, 10, 5)
    expect(formatDay(date)).toBe('05.11.2027')
    expect(formatMonth(date)).toBe('11.2027')
  })

  it('adds days across a month end', () => {
    expect(formatDay(addDays(new Date(2026, 10, 24, 12), 30))).toBe(
      '24.12.2026',
    )
  })

  it('counts the days to a date, rounding up', () => {
    const from = new Date('2026-11-24T12:00:00Z')
    expect(daysBetween(from, new Date('2026-12-03T00:00:00Z'))).toBe(9)
    expect(daysBetween(from, from)).toBe(0)
  })
})
