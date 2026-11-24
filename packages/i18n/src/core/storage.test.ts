import { describe, expect, it } from 'vitest'
import { memoryStorage } from '../../test/support.ts'
import {
  accountStorageKey,
  browserLocaleStorage,
  storageKey,
} from './storage.ts'

describe('browserLocaleStorage', () => {
  it('round-trips a locale under one key per slot', () => {
    const backing = memoryStorage()
    const storage = browserLocaleStorage(() => backing)
    storage.write('chosen', 'it')
    storage.write('account', 'de')
    expect(backing.getItem(storageKey)).toBe('it')
    expect(backing.getItem(accountStorageKey)).toBe('de')
    expect(storage.read('chosen')).toBe('it')
    expect(storage.read('account')).toBe('de')
  })

  it('clears the subject with the account slot', () => {
    const backing = memoryStorage()
    const storage = browserLocaleStorage(() => backing)
    storage.write('account', 'de')
    storage.writeSubject('u1')
    expect(storage.readSubject()).toBe('u1')
    storage.clear('account')
    expect(storage.readSubject()).toBeNull()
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
