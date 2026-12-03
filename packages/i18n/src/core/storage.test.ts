import { describe, expect, it } from 'vitest'
import { memoryStorage } from '../../test/support.ts'
import { browserLocaleStorage, storageKey } from './storage.ts'

describe('browserLocaleStorage', () => {
  it('keeps the anonymous choice in localStorage under one key, and the account language apart', () => {
    const backing = memoryStorage()
    const storage = browserLocaleStorage(() => backing)
    storage.write('chosen', 'it')
    storage.write('account', 'de')
    expect(backing.getItem(storageKey)).toBe('it')
    expect(backing.length).toBe(1)
    expect(storage.read('chosen')).toBe('it')
    expect(storage.read('account')).toBe('de')
  })

  it('keeps the account language in the cookie it is given, and in no storage', () => {
    const backing = memoryStorage()
    let held: string | null = null
    const storage = browserLocaleStorage(() => backing, {
      get: () => held,
      set: (value) => (held = value),
      clear: () => (held = null),
    })
    storage.write('account', 'de')
    expect(held).toBe('de')
    expect(backing.length).toBe(0)
    expect(storage.read('account')).toBe('de')
    storage.clear('account')
    expect(held).toBeNull()
  })

  it('clears one slot and leaves the other', () => {
    const backing = memoryStorage()
    const storage = browserLocaleStorage(() => backing)
    storage.write('chosen', 'it')
    storage.write('account', 'de')
    storage.clear('account')
    expect(storage.read('account')).toBeNull()
    expect(storage.read('chosen')).toBe('it')
  })

  it('ignores a stored value that is not a locale', () => {
    const backing = memoryStorage()
    backing.setItem(storageKey, 'klingon')
    expect(browserLocaleStorage(() => backing).read('chosen')).toBeNull()
  })

  it('survives storage that throws on access', () => {
    const storage = browserLocaleStorage(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    expect(storage.read('chosen')).toBeNull()
    expect(() => storage.write('chosen', 'de')).not.toThrow()
    expect(() => storage.clear('account')).not.toThrow()
  })

  it('survives storage whose items throw', () => {
    const backing = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('quota')
      },
    } as unknown as Storage
    const storage = browserLocaleStorage(() => backing)
    expect(storage.read('chosen')).toBeNull()
    expect(() => storage.write('chosen', 'de')).not.toThrow()
    expect(() => storage.clear('account')).not.toThrow()
  })
})
