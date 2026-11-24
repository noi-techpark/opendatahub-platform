import { describe, expect, it } from 'vitest'
import { memoryStorage } from '../../test/support.ts'
import { browserLocaleStorage, storageKey } from './storage.ts'

describe('browserLocaleStorage', () => {
  it('round-trips a locale under one key', () => {
    const backing = memoryStorage()
    const storage = browserLocaleStorage(() => backing)
    storage.write('it')
    expect(backing.getItem(storageKey)).toBe('it')
    expect(storage.read()).toBe('it')
  })

  it('ignores a stored value that is not a locale', () => {
    const backing = memoryStorage()
    backing.setItem(storageKey, 'klingon')
    expect(browserLocaleStorage(() => backing).read()).toBeNull()
  })

  it('survives storage that throws on access', () => {
    const storage = browserLocaleStorage(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    expect(storage.read()).toBeNull()
    expect(() => storage.write('de')).not.toThrow()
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
    expect(storage.read()).toBeNull()
    expect(() => storage.write('de')).not.toThrow()
  })
})
