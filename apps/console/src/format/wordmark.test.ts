import { describe, expect, it } from 'vitest'
import { badgeOf, wordmarkOf } from './wordmark.ts'

describe('wordmarkOf', () => {
  it.each([
    ['Catalog', ['Catalog']],
    ['Catalog backoffice', ['Catalog', 'backoffice']],
    ['Parking control tower', ['Parking', 'control tower']],
    ['  ', []],
  ])('stacks %j as %j', (label, lines) => {
    expect(wordmarkOf(label)).toEqual(lines)
  })
})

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
