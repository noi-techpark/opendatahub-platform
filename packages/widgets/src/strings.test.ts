// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest'
import { languages, resolveLanguage, translator } from './language.ts'
import { chartLabels, strings as chart } from './timeseries-chart/strings.ts'

const placeholders = (text: string) =>
  [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort()

describe.each([
  ['chart', chart],
  ['chart labels', chartLabels],
] as const)('%s strings', (_name, table) => {
  it.each(languages)(
    'has every English key in %s, with the same placeholders and no empty text',
    (language) => {
      expect(Object.keys(table[language]).sort()).toEqual(
        Object.keys(table.en).sort(),
      )
      for (const [key, text] of Object.entries(table[language])) {
        expect(text.trim(), key).not.toBe('')
        expect(placeholders(text), key).toEqual(
          placeholders((table.en as Record<string, string>)[key]!),
        )
      }
    },
  )
})

describe('language', () => {
  it('resolves supported tags and falls back to English', () => {
    expect(resolveLanguage('it')).toBe('it')
    expect(resolveLanguage('de-AT')).toBe('de')
    expect(resolveLanguage('DE')).toBe('de')
    expect(resolveLanguage('fr')).toBe('en')
    expect(resolveLanguage(null)).toBe('en')
  })

  it('falls back to English for a text a language lacks and fills placeholders', () => {
    const table = {
      en: { a: 'Hello {name}', b: 'Only English' },
      it: { a: 'Ciao {name}' },
      de: { a: 'Hallo {name}', b: 'Nur' },
    } as never
    const t = translator(table, 'it') as (
      key: string,
      values?: Record<string, string>,
    ) => string
    expect(t('a', { name: 'Anna' })).toBe('Ciao Anna')
    expect(t('b')).toBe('Only English')
  })
})
