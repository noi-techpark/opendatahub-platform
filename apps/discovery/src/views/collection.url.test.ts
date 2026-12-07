import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import { collectionUrl } from './collection.url.ts'

describe('the URL of a collection', () => {
  it('reads and writes the data types of the table', () => {
    const state = collectionUrl.read(
      '?nature=archive&nature=realtime&utm_source=mail',
    )
    expect(state.nature).toEqual(['archive', 'realtime'])
    expect(
      serialize(
        collectionUrl.write(
          state,
          '?utm_source=mail&nature=archive&nature=realtime',
        ),
      ),
    ).toBe('utm_source=mail&nature=archive&nature=realtime')
  })

  it('reads and writes the whole table state as one link', () => {
    const link =
      'q=all+operators&standard=gtfs&standard=siri&media=application/xml&nature=realtime&lifecycle=beta&access=closed&provider=Municipality+of+Bolzano&provider=SASA&license=CC0-1.0&license=none&sort=provider&page=2&pagesize=20'
    const state = collectionUrl.read(`?${link}`)
    expect(state).toEqual({
      q: 'all operators',
      standard: ['gtfs', 'siri'],
      media: 'application/xml',
      nature: ['realtime'],
      lifecycle: ['beta'],
      access: 'closed',
      provider: ['Municipality of Bolzano', 'SASA'],
      license: ['CC0-1.0', 'none'],
      sort: 'provider',
      page: 2,
      pagesize: 20,
    })
    expect(
      collectionUrl.read(`?${serialize(collectionUrl.write(state))}`),
    ).toEqual(state)
  })

  it('drops what the catalog does not know and writes nothing for the defaults', () => {
    const state = collectionUrl.read(
      '?nature=live&standard=ftp&access=maybe&health=sleeping&sort=nonsense&page=0&pagesize=15',
    )
    expect(state).toEqual(collectionUrl.defaults())
    expect(serialize(collectionUrl.write(collectionUrl.defaults()))).toBe('')
    expect(collectionUrl.defaults()).toMatchObject({
      sort: 'title',
      page: 1,
      pagesize: 10,
    })
    expect(
      serialize(collectionUrl.write({ nature: [] }, '?nature=static')),
    ).toBe('')
  })

  it('pushes a history entry for a filter and replaces for the search text', () => {
    const before = collectionUrl.defaults()
    expect(
      collectionUrl.diff(before, { ...before, nature: ['realtime'] }).history,
    ).toBe('push')
    expect(collectionUrl.diff(before, { ...before, q: 'bus' }).history).toBe(
      'replace',
    )
    expect(
      collectionUrl.diff(before, { ...before, q: 'bus', page: 2 }).history,
    ).toBe('push')
  })
})
