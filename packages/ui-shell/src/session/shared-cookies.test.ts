import { describe, expect, it } from 'vitest'
import { sharedCookies } from './shared-cookies.ts'

const nonce = 'Zm9vYmFyYmF6cXV4MTIz'

/** A document whose cookies follow the rules of Max-Age; every line written is kept. */
function fakeDocument() {
  const stored = new Map<string, string>()
  const written: string[] = []
  return {
    written,
    get cookie() {
      return [...stored].map(([name, value]) => `${name}=${value}`).join('; ')
    },
    set cookie(line: string) {
      written.push(line)
      const [pair, ...attributes] = line.split('; ')
      const at = pair!.indexOf('=')
      const name = pair!.slice(0, at)
      if (attributes.includes('Max-Age=0')) stored.delete(name)
      else stored.set(name, pair!.slice(at + 1))
    },
  }
}

describe('sharedCookies', () => {
  it('writes each cookie on the domain of the environment for every path, SameSite=Lax, and Secure on https', () => {
    const page = fakeDocument()
    const cookies = sharedCookies(
      { cookieDomain: 'opendatahub.com' },
      page,
      true,
    )
    cookies.session.set(nonce)
    cookies.language.set('it')
    expect(page.written[0]).toBe(
      `opendatahub-session=${nonce}; Path=/; SameSite=Lax; Domain=opendatahub.com; Secure`,
    )
    expect(page.written[1]).toContain(`opendatahub-language=${nonce}.it`)
    expect(page.written.join(' ')).not.toMatch(/HttpOnly|Max-Age=[1-9]|Expires/)
  })

  it('writes host-only cookies without a domain, and without Secure on http', () => {
    const page = fakeDocument()
    sharedCookies({}, page, false).session.set(nonce)
    expect(page.written[0]).not.toContain('Domain=')
    expect(page.written[0]).not.toContain('Secure')
  })

  it('clears a cookie with the attributes it was written with', () => {
    const page = fakeDocument()
    const cookies = sharedCookies(
      { cookieDomain: 'opendatahub.com' },
      page,
      true,
    )
    cookies.session.set(nonce)
    cookies.session.clear()
    expect(cookies.session.get()).toBeNull()
    expect(page.written.at(-1)).toContain('Domain=opendatahub.com')
    expect(page.written.at(-1)).toContain('Max-Age=0')
  })

  it('believes only a nonce as the hint, so a forged flag is none', () => {
    const page = fakeDocument()
    const cookies = sharedCookies({}, page, false)
    cookies.session.set('1')
    expect(cookies.session.get()).toBeNull()
    cookies.session.set(nonce)
    expect(cookies.session.get()).toBe(nonce)
  })

  it('reads the language only while it carries the nonce of the hint', () => {
    const page = fakeDocument()
    const cookies = sharedCookies({}, page, false)
    cookies.language.set('it')
    expect(cookies.language.get()).toBeNull()
    cookies.session.set(nonce)
    cookies.language.set('it')
    expect(cookies.language.get()).toBe('it')
    cookies.session.set('QUJDREVGR0hJSktMTU5P')
    expect(cookies.language.get()).toBeNull()
  })

  it('survives a browser that refuses cookies', () => {
    const page = {
      get cookie(): string {
        throw new Error('blocked')
      },
      set cookie(_line: string) {
        throw new Error('blocked')
      },
    }
    const cookies = sharedCookies({}, page, false)
    expect(() => cookies.session.set(nonce)).not.toThrow()
    expect(cookies.session.get()).toBeNull()
  })
})
