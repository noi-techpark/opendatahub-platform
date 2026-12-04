import { describe, expect, it } from 'vitest'
import { apiUrlOf, filtersOf, languageOf, limitOf } from './attributes.ts'

describe('the attributes', () => {
  it('name the filters, space-separated, leaving out what the catalog does not know', () => {
    expect(
      filtersOf({
        subjects:
          ' collection:parking-stations  app:console data-service:opendatahub-timeseries-api collection:parking-stations',
        kinds: 'deprecation gossip removal',
        severity: 'notice breaking',
      }),
    ).toEqual({
      subjects: [
        'collection:parking-stations',
        'data-service:opendatahub-timeseries-api',
      ],
      kinds: ['deprecation', 'removal'],
      severities: ['notice', 'breaking'],
    })
    expect(filtersOf({})).toEqual({ subjects: [], kinds: [], severities: [] })
  })

  it('show 1 to 20 entries, 5 when the limit is missing or out of range', () => {
    expect(limitOf('3')).toBe(3)
    expect(limitOf('20')).toBe(20)
    expect(limitOf('21')).toBe(5)
    expect(limitOf('2.5')).toBe(5)
    expect(limitOf(undefined)).toBe(5)
  })

  it('speak the element’s language, else the page’s, else English', () => {
    expect(languageOf('de-AT', 'it')).toBe('de')
    expect(languageOf(undefined, 'it-IT')).toBe('it')
    expect(languageOf('fr', 'es')).toBe('en')
  })

  it('read from the origin the page names, else the build’s catalog', () => {
    const fallback = 'https://catalog.build.example'
    expect(apiUrlOf('https://api.example/v1/', fallback)).toBe(
      'https://api.example',
    )
    expect(apiUrlOf('javascript:alert(1)', fallback)).toBe(fallback)
    expect(apiUrlOf(undefined, fallback)).toBe(fallback)
  })
})
