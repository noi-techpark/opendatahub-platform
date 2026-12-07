import { describe, expect, it } from 'vitest'
import { isSafeHref, parseLinks } from './links.ts'

describe('isSafeHref', () => {
  it.each([
    ['https://opendatahub.com/datasets', true],
    ['http://localhost:8800/', true],
    ['/datasets', true],
    ['./datasets?q=a', true],
    ['#top', true],
    ['javascript:alert(1)', false],
    ['  javascript:alert(1)', false],
    ['java\tscript:alert(1)', false],
    ['data:text/html,x', false],
    ['mailto:a@b.c', false],
    ['http://', false],
  ])('%j is %j', (href, safe) => {
    expect(isSafeHref(href)).toBe(safe)
  })
})

describe('parseLinks', () => {
  it('reads label and href of each entry', () => {
    expect(
      parseLinks(
        '[{"label":"Collections","href":"https://d.example/"},{"label":" Docs ","href":"/docs"}]',
      ),
    ).toEqual([
      {
        label: 'Collections',
        href: 'https://d.example/',
        variant: 'secondary',
      },
      { label: 'Docs', href: '/docs', variant: 'secondary' },
    ])
  })

  it('gives nothing for nothing, malformed JSON or JSON that is not an array', () => {
    for (const value of [
      undefined,
      '',
      '[',
      '{"label":"a","href":"/a"}',
      '3',
    ]) {
      expect(parseLinks(value)).toEqual([])
    }
  })

  it('drops entries that are not links', () => {
    expect(
      parseLinks(
        JSON.stringify([
          null,
          'x',
          { label: 'No href' },
          { href: '/no-label' },
          { label: '  ', href: '/blank' },
          { label: 'Script', href: 'javascript:alert(1)' },
          { label: 'Number', href: 5 },
          { label: 'Ok', href: 'https://d.example' },
        ]),
      ),
    ).toEqual([
      { label: 'Ok', href: 'https://d.example', variant: 'secondary' },
    ])
  })

  it("takes each button's variant, secondary unless it says primary", () => {
    expect(
      parseLinks(
        JSON.stringify([
          { label: 'A', href: '/a', variant: 'primary' },
          { label: 'B', href: '/b', variant: 'secondary' },
          { label: 'C', href: '/c' },
          { label: 'D', href: '/d', variant: 'loud' },
        ]),
      ).map((link) => link.variant),
    ).toEqual(['primary', 'secondary', 'secondary', 'secondary'])
  })
})
