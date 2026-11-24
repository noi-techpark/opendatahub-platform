import { describe, expect, it } from 'vitest'
import { descriptionOf } from './description.ts'

describe('descriptionOf', () => {
  it('takes the language shown, else English, else nothing', () => {
    expect(descriptionOf({ en: 'a', it: 'b' }, 'it')).toBe('b')
    expect(descriptionOf({ en: 'a' }, 'de')).toBe('a')
    expect(descriptionOf({ it: 'b' }, 'de')).toBeUndefined()
    expect(descriptionOf({}, 'en')).toBeUndefined()
    expect(descriptionOf({ en: 'a', de: '' }, 'de')).toBe('a')
  })
})
