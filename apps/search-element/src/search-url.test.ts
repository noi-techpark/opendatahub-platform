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

  it('falls back to the default of the build for nothing, nonsense or a script URL', () => {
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
  it('sends the text to the search at the root of discovery', () => {
    expect(searchUrl('https://d.example', { q: ' parking spots ' })).toBe(
      'https://d.example/?q=parking+spots',
    )
  })

  it('keeps the path discovery is served under', () => {
    expect(searchUrl('https://d.example/catalog/', { q: 'x' })).toBe(
      'https://d.example/catalog/?q=x',
    )
  })

  it('leaves out an empty text', () => {
    expect(searchUrl('https://d.example', { q: '  ' })).toBe(
      'https://d.example/',
    )
    expect(searchUrl('https://d.example', {})).toBe('https://d.example/')
  })

  it('encodes what could break out of the query', () => {
    expect(searchUrl('https://d.example', { q: 'a&category=x#y' })).toBe(
      'https://d.example/?q=a%26category%3Dx%23y',
    )
  })

  it('does not trust the base it is given', () => {
    expect(searchUrl('javascript:alert(1)', { q: 'x' })).toBe(
      `${defaultDiscoveryUrl}/?q=x`,
    )
  })
})
