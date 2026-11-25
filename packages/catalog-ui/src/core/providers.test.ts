import { describe, expect, it } from 'vitest'
import { accessRequestFor, providerLicenses, summarize } from './providers.ts'

describe('accessRequestFor', () => {
  it('names the address of a mailto link without its subject', () => {
    expect(
      accessRequestFor({
        closed: true,
        accessRequest: 'mailto:help%40example.com?subject=x',
      }),
    ).toEqual({
      href: 'mailto:help%40example.com?subject=x',
      target: 'help@example.com',
      kind: 'email',
    })
  })

  it('names the host of a web link', () => {
    expect(
      accessRequestFor({
        closed: true,
        accessRequest: 'https://forms.example/ask',
      }),
    ).toEqual({
      href: 'https://forms.example/ask',
      target: 'forms.example',
      kind: 'web',
    })
  })

  it('has nothing for an open provider or a closed one without a way to ask', () => {
    expect(
      accessRequestFor({ closed: false, accessRequest: 'mailto:a@b.c' }),
    ).toBeUndefined()
    expect(accessRequestFor({ closed: true })).toBeUndefined()
  })
})

describe('providerLicenses', () => {
  it('lists each licence once and skips providers without one', () => {
    expect(
      providerLicenses([
        { license: 'CC0-1.0' },
        {},
        { license: 'CC0-1.0' },
        { license: 'CC-BY-4.0' },
      ]),
    ).toEqual(['CC0-1.0', 'CC-BY-4.0'])
  })
})

describe('summarize', () => {
  it('shows three names and counts the rest', () => {
    expect(summarize(['a', 'b', 'c', 'd', 'e'])).toEqual({
      shown: ['a', 'b', 'c'],
      more: 2,
    })
    expect(summarize(['a'])).toEqual({ shown: ['a'], more: 0 })
  })
})
