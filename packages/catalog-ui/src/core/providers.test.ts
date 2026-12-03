import { describe, expect, it } from 'vitest'
import {
  accessPlanOf,
  accessRequestFor,
  accessRequestPath,
  deciderKey,
  hasDeciders,
  licenseStateOf,
  providerKey,
  providerLicenses,
  providerPath,
  summarize,
  technicalOf,
} from './providers.ts'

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

describe('providerKey and providerPath', () => {
  it('tells a registered provider by id and a free-text one by its trimmed name', () => {
    expect(providerKey({ id: 'a22', name: 'A22' })).toBe('a22')
    expect(providerKey({ name: ' Some operator ' })).toBe('Some operator')
  })

  it('has a page for a registered provider only', () => {
    expect(providerPath({ id: 'a22', name: 'A22' })).toBe('/providers/a22')
    expect(providerPath({ name: 'Some operator' })).toBeUndefined()
  })
})

describe('technicalOf', () => {
  const noi = { id: 'noi-techpark', name: 'NOI Techpark' }
  it('is the technical provider unless it is the provider itself', () => {
    expect(
      technicalOf({
        provider: { id: 'a22', name: 'A22' },
        technicalProvider: noi,
        closed: false,
      }),
    ).toEqual(noi)
    expect(
      technicalOf({
        provider: { ...noi, name: 'Old name' },
        technicalProvider: noi,
        closed: false,
      }),
    ).toBeUndefined()
    expect(
      technicalOf({
        provider: { name: 'X ' },
        technicalProvider: { name: 'X' },
        closed: false,
      }),
    ).toBeUndefined()
    expect(technicalOf({ technicalProvider: noi, closed: false })).toEqual(noi)
    expect(technicalOf({ provider: noi, closed: false })).toBeUndefined()
  })
})

describe('accessPlanOf', () => {
  const closed = (name: string | undefined, accessRequest?: string) => ({
    provider: name === undefined ? undefined : refOf(name),
    closed: true,
    accessRequest,
  })
  const refOf = (name: string) =>
    name === 'A22' ? { id: 'a22', name } : { name }

  it('names each closed provider once and groups them by distinct link', () => {
    const plan = accessPlanOf([
      {
        providers: [
          { provider: { name: 'Open' }, closed: false },
          closed('A22', 'https://forms.example/ask'),
        ],
      },
      {
        providers: [
          closed('A22', 'https://forms.example/ask'),
          closed('IDM', 'https://forms.example/ask'),
          closed('LTS', 'mailto:ask@example.org'),
        ],
      },
    ])
    expect(plan.providers).toEqual([
      { id: 'a22', name: 'A22' },
      { name: 'IDM' },
      { name: 'LTS' },
    ])
    expect(plan.unnamed).toBe(false)
    expect(plan.targets).toEqual([
      {
        href: 'https://forms.example/ask',
        target: 'forms.example',
        kind: 'web',
        providers: [{ id: 'a22', name: 'A22' }, { name: 'IDM' }],
        unnamed: false,
      },
      {
        href: 'mailto:ask@example.org',
        target: 'ask@example.org',
        kind: 'email',
        providers: [{ name: 'LTS' }],
        unnamed: false,
      },
    ])
  })

  it('counts closed data that names no provider without inventing one', () => {
    const plan = accessPlanOf([
      { providers: [closed(undefined, 'mailto:ask@example.org')] },
    ])
    expect(plan.providers).toEqual([])
    expect(plan.unnamed).toBe(true)
    expect(hasDeciders(plan)).toBe(true)
    expect(plan.targets[0]).toMatchObject({ providers: [], unnamed: true })
  })

  it('has nothing for open distributions or none', () => {
    const none = { providers: [], unnamed: false, targets: [] }
    expect(
      accessPlanOf([
        { providers: [{ provider: { name: 'Open' }, closed: false }] },
        {},
      ]),
    ).toEqual(none)
    expect(accessPlanOf([])).toEqual(none)
    expect(hasDeciders(none)).toBe(false)
  })

  it('narrows to one provider by its key', () => {
    const entries = [
      closed('A22', 'https://a.example'),
      closed('IDM', 'https://b.example'),
      closed(undefined, 'https://c.example'),
    ]
    const byName = accessPlanOf([{ providers: entries }], 'IDM')
    expect(byName.providers).toEqual([{ name: 'IDM' }])
    expect(byName.unnamed).toBe(false)
    expect(byName.targets.map((target) => target.href)).toEqual([
      'https://b.example',
    ])
    const unnamedOnly = accessPlanOf([{ providers: entries }], '')
    expect(unnamedOnly.providers).toEqual([])
    expect(unnamedOnly.unnamed).toBe(true)
    expect(unnamedOnly.targets.map((target) => target.href)).toEqual([
      'https://c.example',
    ])
    expect(deciderKey(entries[2]!)).toBe('')
    expect(deciderKey(entries[1]!)).toBe('IDM')
    const byId = accessPlanOf([{ providers: entries }], 'a22')
    expect(byId.targets.map((target) => target.href)).toEqual([
      'https://a.example',
    ])
  })
})

describe('licenseStateOf', () => {
  it('is given, given with the access for a closed provider, or not stated', () => {
    expect(licenseStateOf({ license: 'CC0-1.0', closed: true })).toBe('given')
    expect(licenseStateOf({ closed: true })).toBe('with-access')
    expect(licenseStateOf({ closed: false })).toBe('none')
  })
})

describe('accessRequestPath', () => {
  it('names the request step of a distribution or a dataset, encoded, with a provider when narrowed', () => {
    expect(accessRequestPath('distribution', 'a.b')).toBe(
      '/distributions/a.b/request',
    )
    expect(accessRequestPath('dataset', 'a b')).toBe('/datasets/a%20b/request')
    expect(accessRequestPath('distribution', 'a.b', '')).toBe(
      '/distributions/a.b/request?provider=',
    )
    expect(accessRequestPath('distribution', 'a.b', 'Bolzano & Co')).toBe(
      '/distributions/a.b/request?provider=Bolzano%20%26%20Co',
    )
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
