import { describe, expect, it } from 'vitest'
import {
  accessPlanOf,
  accessRequestFor,
  accessRequestPath,
  licenseStateOf,
  providerLicenses,
  summarize,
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

describe('accessPlanOf', () => {
  const closed = (name: string, accessRequest?: string) => ({
    name,
    closed: true,
    accessRequest,
  })

  it('names each closed provider once and groups them by distinct link', () => {
    const plan = accessPlanOf([
      {
        providers: [
          { name: 'Open', closed: false },
          closed('A22', 'https://forms.example/ask'),
        ],
      },
      {
        providers: [
          closed(' A22 ', 'https://forms.example/ask'),
          closed('IDM', 'https://forms.example/ask'),
          closed('LTS', 'mailto:ask@example.org'),
        ],
      },
    ])
    expect(plan.providers).toEqual(['A22', 'IDM', 'LTS'])
    expect(plan.targets).toEqual([
      {
        href: 'https://forms.example/ask',
        target: 'forms.example',
        kind: 'web',
        providers: ['A22', 'IDM'],
      },
      {
        href: 'mailto:ask@example.org',
        target: 'ask@example.org',
        kind: 'email',
        providers: ['LTS'],
      },
    ])
    expect(plan.withoutTarget).toEqual([])
  })

  it('names the closed providers that gave no link, whatever the others gave', () => {
    const plan = accessPlanOf([
      {
        providers: [
          closed('A22'),
          closed('IDM', 'https://forms.example/ask'),
          closed('LTS', 'javascript:alert(1)'),
        ],
      },
    ])
    expect(plan.targets.map((target) => target.providers)).toEqual([['IDM']])
    expect(plan.withoutTarget).toEqual(['A22', 'LTS'])
  })

  it('has nothing for open distributions or none', () => {
    const none = { providers: [], targets: [], withoutTarget: [] }
    expect(
      accessPlanOf([{ providers: [{ name: 'Open', closed: false }] }, {}]),
    ).toEqual(none)
    expect(accessPlanOf([])).toEqual(none)
  })

  it('narrows to one provider', () => {
    const plan = accessPlanOf(
      [
        {
          providers: [
            closed('A22', 'https://a.example'),
            closed('IDM', 'https://b.example'),
          ],
        },
      ],
      'IDM',
    )
    expect(plan.providers).toEqual(['IDM'])
    expect(plan.targets.map((target) => target.href)).toEqual([
      'https://b.example',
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
