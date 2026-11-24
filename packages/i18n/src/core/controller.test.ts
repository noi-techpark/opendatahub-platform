import { describe, expect, it, vi } from 'vitest'
import { createLocale } from './controller.ts'
import { memoryStorage } from '../../test/support.ts'
import {
  accountStorageKey,
  browserLocaleStorage,
  storageKey,
  subjectStorageKey,
} from './storage.ts'

function setup(stored?: string) {
  const backing = memoryStorage(stored ? { [storageKey]: stored } : {})
  const storage = browserLocaleStorage(() => backing)
  const root = document.createElement('html')
  return { backing, storage, page: { documentElement: root } }
}

describe('createLocale', () => {
  it('starts from the browser languages and sets <html lang>', () => {
    const { storage, page } = setup()
    const locale = createLocale({
      storage,
      languages: ['de-AT'],
      document: page,
    })
    expect(locale.get()).toBe('de')
    expect(page.documentElement.lang).toBe('de')
  })

  it('lets a stored choice win over the browser', () => {
    const { storage, page } = setup('it')
    const locale = createLocale({ storage, languages: ['de'], document: page })
    expect(locale.get()).toBe('it')
  })

  it('stores a choice, updates lang and notifies subscribers', () => {
    const { backing, storage, page } = setup()
    const locale = createLocale({ storage, languages: ['en'], document: page })
    const listener = vi.fn()
    locale.subscribe(listener)
    locale.set('it')
    expect(locale.get()).toBe('it')
    expect(backing.getItem(storageKey)).toBe('it')
    expect(page.documentElement.lang).toBe('it')
    expect(listener).toHaveBeenCalledWith('it')
  })

  it('leaves the page alone when told there is no document', () => {
    const before = document.documentElement.lang
    const { storage } = setup()
    const locale = createLocale({ storage, languages: ['de'], document: null })
    locale.set('it')
    expect(document.documentElement.lang).toBe(before)
  })

  it('uses the page document when none is given', () => {
    const { storage } = setup()
    createLocale({ storage, languages: ['de'] })
    expect(document.documentElement.lang).toBe('de')
  })

  it('works when nothing can be stored', () => {
    const storage = browserLocaleStorage(() => {
      throw new Error('blocked')
    })
    const locale = createLocale({ storage, languages: ['it'], document: null })
    locale.set('de')
    expect(locale.get()).toBe('de')
  })
})

describe('precedence', () => {
  it.each([
    ['IAM preference over stored choice and browser', 'de', 'it', ['en'], 'de'],
    ['stored choice when IAM has none', null, 'it', ['de'], 'it'],
    ['browser when nothing is stored or saved', null, undefined, ['de'], 'de'],
    ['English when nothing matches', null, undefined, ['fr'], 'en'],
  ] as const)('%s', (_name, remote, stored, languages, expected) => {
    const { storage, page } = setup(stored)
    const locale = createLocale({
      storage,
      languages: [...languages],
      document: page,
    })
    locale.signIn('u1')
    locale.adopt(remote)
    expect(locale.get()).toBe(expected)
    expect(page.documentElement.lang).toBe(expected)
  })

  it('adopting is not a switch: onChange stays quiet, subscribers hear it', () => {
    const { storage, page } = setup()
    const locale = createLocale({ storage, languages: ['en'], document: page })
    const changed = vi.fn()
    const subscribed = vi.fn()
    locale.onChange(changed)
    locale.subscribe(subscribed)
    locale.signIn('u1')
    locale.adopt('de')
    expect(changed).not.toHaveBeenCalled()
    expect(subscribed).toHaveBeenCalledWith('de')
  })

  it('an adopted preference is kept apart from the anonymous choice and dropped at sign-out', () => {
    const { backing, storage, page } = setup('it')
    const locale = createLocale({ storage, languages: ['en'], document: page })
    locale.signIn('u1')
    locale.adopt('de')
    expect(backing.getItem(accountStorageKey)).toBe('de')
    expect(backing.getItem(storageKey)).toBe('it')
    locale.release()
    expect(locale.get()).toBe('it')
    expect(backing.getItem(accountStorageKey)).toBeNull()
    expect(
      createLocale({ storage, languages: ['en'], document: page }).get(),
    ).toBe('it')
  })

  it('the next person with no preference gets the anonymous choice, not the last language', () => {
    const { storage, page } = setup()
    const locale = createLocale({ storage, languages: ['en'], document: page })
    locale.signIn('u1')
    locale.adopt('de')
    locale.release()
    locale.signIn('u1')
    locale.adopt(null)
    expect(locale.get()).toBe('en')
  })

  it('a reload starts from the language kept for the account, until the person is known', () => {
    const { backing, storage, page } = setup('it')
    backing.setItem(accountStorageKey, 'de')
    backing.setItem(subjectStorageKey, 'u1')
    const locale = createLocale({ storage, languages: ['en'], document: page })
    expect(locale.get()).toBe('de')
  })

  it('keeps that language for the same person who signs in again after the reload', () => {
    const { backing, storage, page } = setup('it')
    backing.setItem(accountStorageKey, 'de')
    backing.setItem(subjectStorageKey, 'u1')
    const locale = createLocale({ storage, languages: ['en'], document: page })
    const subscribed = vi.fn()
    locale.subscribe(subscribed)
    locale.signIn('u1')
    expect(locale.get()).toBe('de')
    expect(subscribed).not.toHaveBeenCalled()
    expect(backing.getItem(accountStorageKey)).toBe('de')
  })

  it('drops it when another person signs in', () => {
    const { backing, storage, page } = setup('it')
    backing.setItem(accountStorageKey, 'de')
    backing.setItem(subjectStorageKey, 'u1')
    const locale = createLocale({ storage, languages: ['en'], document: page })
    locale.signIn('u2')
    expect(locale.get()).toBe('it')
    expect(backing.getItem(accountStorageKey)).toBeNull()
    expect(backing.getItem(subjectStorageKey)).toBeNull()
  })

  it('an anonymous choice outranks a language left by a session that lapsed', () => {
    const { backing, storage, page } = setup()
    backing.setItem(accountStorageKey, 'de')
    backing.setItem(subjectStorageKey, 'u1')
    const locale = createLocale({ storage, languages: ['en'], document: page })
    expect(locale.get()).toBe('de')
    locale.set('it')
    expect(locale.get()).toBe('it')
    expect(backing.getItem(storageKey)).toBe('it')
    expect(backing.getItem(accountStorageKey)).toBeNull()
  })

  it('records whose language the account slot holds', () => {
    const { backing, storage, page } = setup()
    const locale = createLocale({ storage, languages: ['en'], document: page })
    locale.signIn('u1')
    locale.adopt('de')
    expect(backing.getItem(subjectStorageKey)).toBe('u1')
    locale.release()
    expect(backing.getItem(subjectStorageKey)).toBeNull()
  })

  it('a reload while signed in starts from the anonymous choice without one', () => {
    const { storage, page } = setup('it')
    const locale = createLocale({ storage, languages: ['de'], document: page })
    expect(locale.get()).toBe('it')
  })

  it('a switch while signed in is kept for the account and reported as signed in', () => {
    const { backing, storage, page } = setup('it')
    const locale = createLocale({ storage, languages: ['en'], document: page })
    const changed = vi.fn()
    locale.onChange(changed)
    locale.signIn('u1')
    locale.adopt('de')
    locale.set('en')
    expect(locale.get()).toBe('en')
    expect(changed).toHaveBeenCalledWith('en', { signedIn: true })
    expect(backing.getItem(accountStorageKey)).toBe('en')
    expect(backing.getItem(storageKey)).toBe('it')
  })

  it('choosing the language already shown does not block the IAM answer', () => {
    const { storage, page } = setup()
    const locale = createLocale({ storage, languages: ['en'], document: page })
    locale.signIn('u1')
    locale.set('en')
    locale.adopt('de')
    expect(locale.get()).toBe('de')
  })

  it('a switch between signIn and adopt wins over the late answer', () => {
    const { storage, page } = setup()
    const locale = createLocale({ storage, languages: ['en'], document: page })
    const changed = vi.fn()
    locale.onChange(changed)
    locale.signIn('u1')
    locale.set('it')
    locale.adopt('de')
    expect(locale.get()).toBe('it')
    expect(changed).toHaveBeenCalledWith('it', { signedIn: true })
  })

  it('an answer from a load that began before a switch is ignored, null included', () => {
    const { backing, storage, page } = setup()
    const locale = createLocale({ storage, languages: ['en'], document: page })
    locale.signIn('u1')
    locale.adopt('de')
    locale.set('it')
    locale.adopt('de')
    locale.adopt(null)
    expect(locale.get()).toBe('it')
    expect(backing.getItem(accountStorageKey)).toBe('it')
  })

  it('an answer after sign-out is ignored', () => {
    const { storage, page } = setup()
    const locale = createLocale({ storage, languages: ['en'], document: page })
    locale.signIn('u1')
    locale.release()
    locale.adopt('de')
    expect(locale.get()).toBe('en')
  })

  it('signing in again after sign-out lets the next answer through', () => {
    const { storage, page } = setup()
    const locale = createLocale({ storage, languages: ['en'], document: page })
    locale.signIn('u1')
    locale.set('it')
    locale.release()
    locale.signIn('u1')
    locale.adopt('de')
    expect(locale.get()).toBe('de')
  })

  it('an anonymous switch is stored in this browser and reported as such', () => {
    const { backing, storage, page } = setup()
    const locale = createLocale({ storage, languages: ['en'], document: page })
    const changed = vi.fn()
    locale.onChange(changed)
    locale.set('de')
    expect(backing.getItem(storageKey)).toBe('de')
    expect(changed).toHaveBeenCalledWith('de', { signedIn: false })
  })

  it('a switch to the current locale reports nothing', () => {
    const { storage, page } = setup()
    const locale = createLocale({ storage, languages: ['it'], document: page })
    const changed = vi.fn()
    locale.onChange(changed)
    locale.signIn('u1')
    locale.adopt(null)
    locale.set('it')
    expect(changed).not.toHaveBeenCalled()
  })

  it('persist reports the current locale for a preference IAM does not hold yet', () => {
    const { storage, page } = setup()
    const locale = createLocale({ storage, languages: ['it'], document: page })
    const changed = vi.fn()
    locale.onChange(changed)
    locale.signIn('u1')
    locale.adopt(null)
    locale.persist()
    expect(changed).toHaveBeenCalledWith('it', { signedIn: true })
  })

  it('does not notify subscribers when the locale stays the same', () => {
    const { storage, page } = setup()
    const locale = createLocale({ storage, languages: ['de'], document: page })
    const subscribed = vi.fn()
    locale.subscribe(subscribed)
    locale.signIn('u1')
    locale.adopt('de')
    locale.set('de')
    expect(subscribed).not.toHaveBeenCalled()
  })
})
