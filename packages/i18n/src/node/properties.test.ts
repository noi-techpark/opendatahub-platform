import { describe, expect, it } from 'vitest'
import { escapeKey, escapeValue, renderProperties } from './properties.ts'

describe('escapeValue', () => {
  it.each([
    ['plain text', 'plain text'],
    ['Prüfen Sie', 'Pr\\u00FCfen Sie'],
    ['Qualcosa è andato', 'Qualcosa \\u00E8 andato'],
    ['Loading…', 'Loading\\u2026'],
    ['emoji 😀', 'emoji \\uD83D\\uDE00'],
    ["Torna all'accesso", "Torna all''accesso"],
    ["Don't send {0}", "Don''t send {0}"],
    ['back\\slash', 'back\\\\slash'],
    ['two\nlines', 'two\\nlines'],
    ['  indented', '\\ \\ indented'],
    ['a = b: c', 'a = b: c'],
  ])('%j', (input, expected) => {
    expect(escapeValue(input)).toBe(expected)
  })

  it('refuses braces that are not numbered arguments', () => {
    expect(() => escapeValue('use {name}')).toThrow(/braces/)
    expect(() => escapeValue('open {')).toThrow(/braces/)
  })
})

describe('escapeKey', () => {
  it('escapes what ends a key and keeps dashes', () => {
    expect(escapeKey('identity-provider-login-label')).toBe(
      'identity-provider-login-label',
    )
    expect(escapeKey('a b=c:d#e!f')).toBe('a\\ b\\=c\\:d\\#e\\!f')
  })
})

describe('renderProperties', () => {
  it('writes a header comment and one line per entry', () => {
    expect(renderProperties([['a', "it's"]], 'Generated')).toBe(
      "# Generated\na=it''s\n",
    )
  })
})
