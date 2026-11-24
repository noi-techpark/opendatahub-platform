import { describe, expect, it } from 'vitest'
import { initialsOf } from './initials.ts'

describe('initialsOf', () => {
  it.each([
    ['Edda Editor', 'EE'],
    ['Anna', 'A'],
    ['  Mary   Ann   Smith ', 'MS'],
    ['Éva Ørsted', 'ÉØ'],
    ['', ''],
    ['   ', ''],
  ])('%j gives %j', (name, initials) => {
    expect(initialsOf(name)).toBe(initials)
  })
})
