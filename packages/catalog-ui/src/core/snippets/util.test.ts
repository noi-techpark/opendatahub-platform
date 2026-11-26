import { describe, expect, it } from 'vitest'
import {
  encodeUnsafe,
  fileStem,
  originOf,
  withoutParams,
  withParams,
} from './util.ts'

describe('withParams', () => {
  it('replaces a parameter whatever the case of its name, and keeps the others as written', () => {
    expect(
      withParams('https://a.test/v1/Poi?PageSize=50&tag=mountain%20bike', {
        pagenumber: 1,
        pagesize: 100,
      }),
    ).toBe(
      'https://a.test/v1/Poi?tag=mountain%20bike&pagenumber=1&pagesize=100',
    )
    expect(
      withoutParams('https://a.test/x?LIMIT=5&Offset=2&where=a.eq.1', [
        'limit',
        'offset',
      ]),
    ).toBe('https://a.test/x?where=a.eq.1')
  })

  it('drops the fragment, which is never sent, so the parameters land before it would have been', () => {
    expect(withParams('https://a.test/Poi#top', { pagenumber: 1 })).toBe(
      'https://a.test/Poi?pagenumber=1',
    )
    expect(withParams('https://a.test/Poi?a=1#top', { pagenumber: 1 })).toBe(
      'https://a.test/Poi?a=1&pagenumber=1',
    )
    expect(withoutParams('https://a.test/Poi?limit=1#top', ['limit'])).toBe(
      'https://a.test/Poi',
    )
  })
})

describe('originOf', () => {
  it.each([
    ['https://a.test/v1/Poi?x=1', 'https://a.test'],
    ['http://127.0.0.1:8080/x', 'http://127.0.0.1:8080'],
    ['https://a.test', 'https://a.test'],
    ['https://a.test?x=1', 'https://a.test'],
    ['not a url', ''],
  ])('takes %s to %s', (url, origin) => {
    expect(originOf(url)).toBe(origin)
  })
})

describe('encodeUnsafe', () => {
  it('leaves an address that is already valid as it is', () => {
    const url =
      'https://a.test/v1/Poi?rawfilter=in(TagIds.%5B%5D,%27x%27)&q=a%20b'
    expect(encodeUnsafe(url)).toBe(url)
  })

  it('escapes what URI.create and urllib refuse, after the authority only', () => {
    expect(
      encodeUnsafe('https://[::1]:8080/p ath?a=[1]&b={x|y}&c="q"&d=`e`&f=<g>'),
    ).toBe(
      'https://[::1]:8080/p%20ath?a=%5B1%5D&b=%7Bx%7Cy%7D&c=%22q%22&d=%60e%60&f=%3Cg%3E',
    )
  })

  it('escapes a lone percent and a control character, not a percent escape', () => {
    expect(encodeUnsafe('https://a.test/x?p=50%&q=%41\n')).toBe(
      'https://a.test/x?p=50%25&q=%41%0A',
    )
  })
})

describe('fileStem', () => {
  it('keeps to lower-case letters, digits and hyphens', () => {
    expect(
      fileStem({ id: 'parking-stations.bolzano.inventory' } as never),
    ).toBe('parking-stations-bolzano-inventory')
    expect(fileStem({ id: "a.b; rm -rf $HOME `x` 'y'/Z" } as never)).toBe(
      'a-b-rm--rf-home-x-y-z',
    )
  })
})
