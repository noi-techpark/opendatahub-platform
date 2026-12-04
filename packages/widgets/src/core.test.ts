// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest'
import * as core from './core.ts'

describe('core', () => {
  it('exports the option, URL and language helpers and no element loader', () => {
    expect(Object.keys(core).sort()).toEqual(
      [
        'camel',
        'effectiveAggregation',
        'filterExpression',
        'kebab',
        'languages',
        'linkHost',
        'linkUrl',
        'longestRange',
        'nativeSchemas',
        'normalizeOptions',
        'parseStations',
        'resolveLanguage',
        'schemas',
        'seriesUrl',
        'stationsUrl',
        'tableUrl',
      ].sort(),
    )
  })

  it('keeps `lang` out of every option schema', () => {
    for (const schema of [
      ...Object.values(core.schemas),
      ...Object.values(core.nativeSchemas),
    ])
      expect(schema.properties).not.toHaveProperty('lang')
  })

  it('limits what a person types into a native widget', () => {
    const limit = (id: string, name: string) =>
      core.nativeSchemas[id]!.properties[name]!.maxLength
    expect(limit('console.section-title', 'title')).toBe(80)
    expect(limit('console.section-title', 'description')).toBe(240)
    expect(limit('console.text', 'text')).toBe(600)
    expect(limit('console.link', 'title')).toBe(60)
    expect(limit('console.link', 'description')).toBe(240)
    expect(limit('console.link', 'label')).toBe(40)
    expect(limit('console.link', 'url')).toBe(2048)
  })

  it('cuts a text to its limit and reports it', () => {
    const { options, errors } = core.normalizeOptions(
      core.nativeSchemas['console.text']!,
      { text: 'x'.repeat(700) },
    )
    expect(String(options.text)).toHaveLength(600)
    expect(errors).toHaveLength(1)
  })

  it('keeps the changelog widget to the kinds, severities and sizes the catalog has', () => {
    const { options, errors } = core.normalizeOptions(
      core.nativeSchemas['console.changelog']!,
      { kinds: ['removal'], severities: ['breaking'], limit: '50' },
    )
    expect(options).toEqual({
      subjects: [],
      kinds: ['removal'],
      severities: ['breaking'],
      limit: '5',
    })
    expect(errors).toHaveLength(1)
  })
})
