import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import { searchElementUrl, urlPrefixOf } from './search-state.ts'

describe('the URL schema of the search element', () => {
  it('reads and writes the same link, and keeps what is not its own', () => {
    const link = '?utm_source=mail&q=bike+sharing'
    const state = searchElementUrl.read(link)
    expect(state).toEqual({ q: 'bike sharing' })
    expect(serialize(searchElementUrl.write(state, link))).toBe(link.slice(1))
  })

  it('does not read a category, which the element no longer holds', () => {
    expect(searchElementUrl.read('?category=tourism')).toEqual({ q: '' })
  })

  it('omits defaults and takes the host prefix', () => {
    expect(serialize(searchElementUrl.write(searchElementUrl.defaults()))).toBe(
      '',
    )
    const schema = searchElementUrl.withPrefix('s.')
    expect(schema.read('?q=x&s.q=park')).toEqual({ q: 'park' })
  })
})

describe('urlPrefixOf', () => {
  it.each([
    ['s.', 's.'],
    [undefined, undefined],
    ['', undefined],
    ['a b', undefined],
  ])('takes the prefix %j as %j', (value, prefix) => {
    expect(urlPrefixOf(value)).toBe(prefix)
  })
})
