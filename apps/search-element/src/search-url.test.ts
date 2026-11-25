import { describe, expect, it } from 'vitest'
import {
  defaultDiscoveryUrl,
  resolveDiscoveryUrl,
  searchUrl,
} from './search-url.ts'

describe('resolveDiscoveryUrl', () => {
  it('takes an http or https URL and drops a trailing slash, query and fragment', () => {
    expect(resolveDiscoveryUrl('http://discovery.localhost:8800/')).toBe(
      'http://discovery.localhost:8800',
    )
    expect(resolveDiscoveryUrl('https://example.org/catalog/?x=1#y')).toBe(
      'https://example.org/catalog',
    )
  })

  it('falls back to production for nothing, nonsense or a script URL', () => {
    for (const value of [
      undefined,
      null,
      '',
      'not a url',
      'javascript:alert(1)',
      'data:text/html,x',
    ]) {
      expect(resolveDiscoveryUrl(value)).toBe(defaultDiscoveryUrl)
    }
  })
})

describe('searchUrl', () => {
  it('sends the text and the category discovery reads from its URL', () => {
    expect(
      searchUrl('https://d.example', {
        q: ' parking spots ',
        category: 'mobility',
      }),
    ).toBe('https://d.example/datasets?q=parking+spots&category=mobility')
  })

  it('leaves out what is empty', () => {
    expect(searchUrl('https://d.example', { q: '  ' })).toBe(
      'https://d.example/datasets',
    )
    expect(searchUrl('https://d.example', { category: 'tourism' })).toBe(
      'https://d.example/datasets?category=tourism',
    )
  })

  it('encodes what could break out of the query', () => {
    expect(searchUrl('https://d.example', { q: 'a&category=x#y' })).toBe(
      'https://d.example/datasets?q=a%26category%3Dx%23y',
    )
  })

  it('does not trust the base it is given', () => {
    expect(searchUrl('javascript:alert(1)', { q: 'x' })).toBe(
      `${defaultDiscoveryUrl}/datasets?q=x`,
    )
  })
})
