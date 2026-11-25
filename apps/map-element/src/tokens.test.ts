import { describe, expect, it } from 'vitest'
import { tokenSheet } from './tokens.ts'

describe('tokenSheet', () => {
  it('registers every custom property of tokens.css with its value as the initial one', () => {
    const sheet = tokenSheet(`
      /* comment: with a colon; and a semicolon */
      :root {
        --odh-header-height: 65px;
        --color-ink: 31 33 37;
        /* a note: --color-fake: 1 1 1; */
        --color-map-kind-1: 237 97 97;
      }`)
    const rules = sheet.split('\n')
    expect(rules).toContain(
      "@property --color-ink { syntax: '*'; inherits: true; initial-value: 31 33 37; }",
    )
    expect(rules).toContain(
      "@property --odh-header-height { syntax: '*'; inherits: true; initial-value: 65px; }",
    )
    expect(rules.some((rule) => rule.includes('--color-map-kind-1'))).toBe(true)
  })

  it('is made from the design system tokens by default', () => {
    const sheet = tokenSheet()
    expect(sheet).toContain('@property --color-surface')
    expect(sheet).toContain('@property --color-map-kind-8')
  })
})
