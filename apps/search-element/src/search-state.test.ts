import { serialize } from '@odh/design-system/url-state'
import { describe, expect, it } from 'vitest'
import { categoryOf, searchElementUrl, urlPrefixOf } from './search-state.ts'

describe('the URL schema of the search element', () => {
  it('reads and writes the same link, and keeps what is not its own', () => {
    const link = '?utm_source=mail&q=bike+sharing&category=tourism'
    const state = searchElementUrl.read(link)
    expect(state).toEqual({ q: 'bike sharing', category: ['tourism'] })
    expect(serialize(searchElementUrl.write(state, link))).toBe(link.slice(1))
  })

  it('holds one category at most, and drops one the catalog does not have', () => {
    expect(
      searchElementUrl.read('?category=tourism&category=mobility').category,
    ).toEqual(['tourism'])
    expect(searchElementUrl.read('?category=nonsense').category).toEqual([])
  })

  it('omits defaults and takes the host prefix', () => {
    expect(serialize(searchElementUrl.write(searchElementUrl.defaults()))).toBe(
      '',
    )
    const schema = searchElementUrl.withPrefix('s.')
    expect(schema.read('?q=x&s.q=park&s.category=mobility')).toEqual({
      q: 'park',
      category: ['mobility'],
    })
  })
})

describe('urlPrefixOf and categoryOf', () => {
  it.each([
    ['s.', 's.'],
    [undefined, undefined],
    ['', undefined],
    ['a b', undefined],
  ])('takes the prefix %j as %j', (value, prefix) => {
    expect(urlPrefixOf(value)).toBe(prefix)
  })

  it('knows the five categories and nothing else', () => {
    expect(categoryOf('mobility')).toBe('mobility')
    expect(categoryOf('transport')).toBeUndefined()
    expect(categoryOf(undefined)).toBeUndefined()
  })
})
