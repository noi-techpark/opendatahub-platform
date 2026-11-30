import { describe, expect, it } from 'vitest'
import {
  liveAnnouncement,
  liveChipText,
  summarizeLive,
} from './live-summary.ts'

const ok = (count: number, updatedAt: number) => ({
  state: 'ok' as const,
  count,
  updatedAt,
})
const waiting = { state: 'waiting' as const, count: 0, updatedAt: undefined }
const error = { state: 'error' as const, count: 0, updatedAt: undefined }

describe('summarizeLive', () => {
  it('waits until a feed has answered', () => {
    expect(summarizeLive([waiting, waiting])).toEqual({
      state: 'waiting',
      feeds: 2,
      vehicles: 0,
      problems: 0,
      updatedAt: undefined,
    })
  })

  it('adds up the vehicles of the feeds that answered and ages them by the oldest', () => {
    expect(summarizeLive([ok(30, 2000), ok(124, 1000), waiting])).toEqual({
      state: 'live',
      feeds: 3,
      vehicles: 154,
      problems: 0,
      updatedAt: 1000,
    })
  })

  it('warns as soon as one feed cannot be read, and keeps counting the others', () => {
    expect(summarizeLive([ok(3, 1000), error])).toMatchObject({
      state: 'warning',
      vehicles: 3,
      problems: 1,
    })
    expect(summarizeLive([error])).toMatchObject({ state: 'warning' })
  })

  it('has nothing to say of no feeds', () => {
    expect(summarizeLive([])).toMatchObject({ state: 'waiting', feeds: 0 })
  })
})

describe('liveChipText', () => {
  const say = (key: string, values: Record<string, string | number> = {}) =>
    `${key}${'count' in values ? `=${values.count}` : ''}`
  const chip = (lines: Parameters<typeof summarizeLive>[0], age = '5 s ago') =>
    liveChipText(summarizeLive(lines), say, age)

  it('waits with one phrase', () => {
    expect(chip([waiting])).toBe('waiting')
  })

  it('names the feeds only when there are several, and the age of the oldest answer', () => {
    expect(chip([ok(30, 1000)])).toBe('label · vehicles=30 · 5 s ago')
    expect(chip([ok(1, 1000)])).toBe('label · vehiclesOne=1 · 5 s ago')
    expect(chip([ok(30, 1000), ok(124, 2000), ok(0, 3000)])).toBe(
      'label · feeds=3 · vehicles=154 · 5 s ago',
    )
  })

  it('says how many feeds could not be read, with or without an answer', () => {
    expect(chip([ok(3, 1000), error, error])).toBe(
      'label · feeds=3 · vehicles=3 · notRead=2 · 5 s ago',
    )
    expect(chip([error])).toBe('label · notReadOne=1')
  })
})

describe('liveAnnouncement', () => {
  const say = (key: string) => key
  it('speaks the state, not the counts', () => {
    const of = (lines: Parameters<typeof summarizeLive>[0]) =>
      liveAnnouncement(summarizeLive(lines), say)
    expect(of([waiting])).toBe('waiting')
    expect(of([ok(3, 1)])).toBe('label')
    expect(of([ok(3, 1), error])).toBe('notReadOne')
    expect(of([error, error])).toBe('notRead')
  })
})
