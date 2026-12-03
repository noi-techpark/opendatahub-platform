import { describe, expect, it, vi } from 'vitest'
import { memoryStorage } from '../../test/support.ts'
import { createLocale } from './controller.ts'
import { browserLocaleStorage } from './storage.ts'

function cookie(initial: string | null = null) {
  let value = initial
  return {
    get: () => value,
    set: (next: string) => {
      value = next
    },
    clear: () => {
      value = null
    },
  }
}

function setup(shared: ReturnType<typeof cookie>, languages = ['en']) {
  const backing = memoryStorage()
  const page = { documentElement: document.createElement('html') }
  const locale = createLocale({
    storage: browserLocaleStorage(() => backing, shared),
    languages,
    document: page,
  })
  return { backing, page, locale }
}

describe('the language shared between the apps of a domain', () => {
  it('is the language of the first frame, before anyone has signed in here', () => {
    const { locale, page } = setup(cookie('it'))
    expect(locale.get()).toBe('it')
    expect(page.documentElement.lang).toBe('it')
  })

  it('is ignored when it is not a language', () => {
    expect(setup(cookie('klingon'), ['de']).locale.get()).toBe('de')
  })

  it('stays when a person signs in, since the cookie is owned by the sign-in it names and not by a subject', () => {
    const shared = cookie('it')
    const { locale } = setup(shared)
    locale.signIn()
    expect(locale.get()).toBe('it')
    expect(shared.get()).toBe('it')
  })

  it('is written when IAM answers and on every switch while signed in, and cleared at sign-out', () => {
    const shared = cookie()
    const { locale } = setup(shared)
    locale.signIn()
    locale.adopt('de')
    expect(shared.get()).toBe('de')
    locale.set('it')
    expect(shared.get()).toBe('it')
    locale.release()
    expect(shared.get()).toBeNull()
  })

  it('is left alone by an anonymous switch, which is kept in this browser only', () => {
    const shared = cookie()
    const { locale, backing } = setup(shared)
    locale.set('de')
    expect(shared.get()).toBeNull()
    expect(backing.getItem('opendatahub.locale')).toBe('de')
  })
})

describe('a person who is expected but not yet confirmed', () => {
  it('has a switch kept for their account, reported as theirs, and outranking what IAM says once they arrive', () => {
    const shared = cookie('it')
    const { locale, backing } = setup(shared)
    const heard = vi.fn()
    locale.onChange(heard)
    locale.expect()
    locale.set('de')
    expect(shared.get()).toBe('de')
    expect(backing.getItem('opendatahub.locale')).toBeNull()
    expect(heard).toHaveBeenCalledExactlyOnceWith('de', { signedIn: true })
    locale.signIn()
    locale.adopt('it')
    expect(locale.get()).toBe('de')
  })

  it('has a switch kept as the anonymous choice once nobody is expected any more', () => {
    const { locale, backing } = setup(cookie())
    locale.expect()
    locale.release()
    locale.set('de')
    expect(backing.getItem('opendatahub.locale')).toBe('de')
  })

  it('treats a switch as anonymous again once the expectation ended without an answer, and lets later switches work', () => {
    const { locale, backing } = setup(cookie('it'))
    const heard = vi.fn()
    locale.onChange(heard)
    locale.expect()
    locale.set('de')
    locale.stopExpecting()
    expect(locale.get()).toBe('de')
    locale.set('en')
    expect(locale.get()).toBe('en')
    expect(heard).toHaveBeenLastCalledWith('en', { signedIn: false })
    expect(backing.getItem('opendatahub.locale')).toBe('en')
    locale.set('it')
    expect(locale.get()).toBe('it')
  })
})
