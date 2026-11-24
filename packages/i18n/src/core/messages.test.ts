import { describe, expect, it } from 'vitest'
import { locales } from './locales.ts'
import { messages } from './messages.ts'

function flatten(tree: unknown, prefix = ''): Map<string, string> {
  const out = new Map<string, string>()
  for (const [key, value] of Object.entries(tree as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') out.set(path, value)
    else for (const [k, v] of flatten(value, path)) out.set(k, v)
  }
  return out
}

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{\s*([\w.-]+)\s*\}/g)].map((m) => m[1]!).sort()
}

const english = flatten(messages.en)

describe.each(locales.filter((locale) => locale !== 'en'))('%s', (locale) => {
  const own = flatten(messages[locale])

  it('has exactly the keys of en', () => {
    const missing = [...english.keys()].filter((key) => !own.has(key))
    const extra = [...own.keys()].filter((key) => !english.has(key))
    expect({ missing, extra }).toEqual({ missing: [], extra: [] })
  })

  it('uses the placeholders of en in every message', () => {
    const differing = [...english]
      .filter(([key]) => own.has(key))
      .filter(
        ([key, text]) =>
          placeholders(own.get(key)!).join() !== placeholders(text).join(),
      )
      .map(([key]) => key)
    expect(differing).toEqual([])
  })

  it('has no empty message', () => {
    const empty = [...own].filter(([, text]) => text.trim() === '')
    expect(empty).toEqual([])
  })
})

describe('en', () => {
  it('has no empty message', () => {
    const empty = [...english].filter(([, text]) => text.trim() === '')
    expect(empty).toEqual([])
  })
})

describe.each(locales)('login area of %s', (locale) => {
  const login = [...flatten(messages[locale].login)]

  it('avoids the syntax vue-i18n reads, which Keycloak reads as well', () => {
    const offending = login
      .filter(([, text]) => /[@|]/.test(text))
      .map(([key]) => key)
    expect(offending).toEqual([])
  })

  it('has braces only as numbered arguments, the one form both read', () => {
    const offending = login
      .filter(([, text]) => /[{}]/.test(text.replace(/\{\d+\}/g, '')))
      .map(([key]) => key)
    expect(offending).toEqual([])
  })
})
