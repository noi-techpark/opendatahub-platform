import { describe, expect, it } from 'vitest'
import { missingTokens, tokenDefaults } from './tokens.ts'

const css = `
  /* comment: with a colon; and a semicolon */
  :root {
    --odh-header-height: 65px;
    --color-ink: 31 33 37;
    /* a note: --color-fake: 1 1 1; */
    --color-map-kind-1: 237 97 97;
  }`

describe('tokenDefaults', () => {
  it('lists every custom property of tokens.css with its value', () => {
    expect(tokenDefaults(css)).toEqual([
      ['--odh-header-height', '65px'],
      ['--color-ink', '31 33 37'],
      ['--color-fake', '1 1 1'],
      ['--color-map-kind-1', '237 97 97'],
    ])
  })

  it('is made from the design system tokens by default', () => {
    const names = tokenDefaults().map(([name]) => name)
    expect(names).toContain('--color-surface')
    expect(names).toContain('--color-map-kind-8')
  })
})

describe('missingTokens', () => {
  const host = document.createElement('div')
  const computed = (set: Record<string, string>) =>
    ({
      getPropertyValue: (name: string) => set[name] ?? '',
    }) as unknown as CSSStyleDeclaration

  it('sets the tokens the page has not set, and only those', () => {
    const rule = missingTokens(
      host,
      css,
      computed({ '--color-ink': '0 0 0', '--odh-header-height': '70px' }),
    )
    expect(rule).toBe(
      ':host { --color-fake: 1 1 1; --color-map-kind-1: 237 97 97; }',
    )
    expect(rule).not.toContain('--color-ink')
  })

  it('has no rule when the page sets them all, and every token when it sets none', () => {
    const all = Object.fromEntries(tokenDefaults(css).map(([n]) => [n, 'x']))
    expect(missingTokens(host, css, computed(all))).toBe('')
    expect(missingTokens(host, css, computed({}))).toContain(
      '--color-ink: 31 33 37;',
    )
  })

  it('reads the page through the computed style of the element it sits in', () => {
    const inside = document.createElement('div')
    inside.style.setProperty('--color-ink', '1 2 3')
    document.body.append(inside)
    expect(missingTokens(inside, css)).not.toContain('--color-ink')
    expect(missingTokens(inside, css)).toContain('--color-map-kind-1')
    inside.remove()
  })
})
