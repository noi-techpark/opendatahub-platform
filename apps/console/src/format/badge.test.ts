import { describe, expect, it } from 'vitest'
import { badgeOf } from './badge.ts'

describe('badgeOf', () => {
  it.each([
    ['Data Browser', 'DB'],
    ['Parking control tower', 'PC'],
    ['Analytics', 'AN'],
    ['X', 'X'],
  ])('badges %j as %j', (label, badge) => {
    expect(badgeOf(label)).toBe(badge)
  })
})
