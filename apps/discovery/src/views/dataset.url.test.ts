import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import { datasetUrl } from './dataset.url.ts'

describe('the URL of a dataset', () => {
  it('reads and writes the data types of the table', () => {
    const state = datasetUrl.read(
      '?nature=archive&nature=realtime&utm_source=mail',
    )
    expect(state.nature).toEqual(['archive', 'realtime'])
    expect(
      serialize(
        datasetUrl.write(
          state,
          '?utm_source=mail&nature=archive&nature=realtime',
        ),
      ),
    ).toBe('utm_source=mail&nature=archive&nature=realtime')
  })

  it('reads and writes the whole table state as one link', () => {
    const link =
      'q=all+operators&standard=gtfs&standard=siri&media=application/xml&nature=realtime&lifecycle=beta&access=closed&provider=municipality-of-bolzano&provider=SASA&license=CC0-1.0&license=none&sort=provider&page=2&pagesize=20'
    const state = datasetUrl.read(`?${link}`)
    expect(state).toEqual({
      q: 'all operators',
      standard: ['gtfs', 'siri'],
      media: 'application/xml',
      nature: ['realtime'],
      lifecycle: ['beta'],
      access: 'closed',
      provider: ['municipality-of-bolzano', 'SASA'],
      license: ['CC0-1.0', 'none'],
      sort: 'provider',
      page: 2,
      pagesize: 20,
    })
    expect(datasetUrl.read(`?${serialize(datasetUrl.write(state))}`)).toEqual(
      state,
    )
  })

  it('drops what the catalog does not know and writes nothing for the defaults', () => {
    const state = datasetUrl.read(
      '?nature=live&standard=ftp&access=maybe&health=sleeping&sort=nonsense&page=0&pagesize=15',
    )
    expect(state).toEqual(datasetUrl.defaults())
    expect(serialize(datasetUrl.write(datasetUrl.defaults()))).toBe('')
    expect(datasetUrl.defaults()).toMatchObject({
      sort: 'title',
      page: 1,
      pagesize: 10,
    })
    expect(serialize(datasetUrl.write({ nature: [] }, '?nature=static'))).toBe(
      '',
    )
  })

  it('pushes a history entry for a filter and replaces for the search text', () => {
    const before = datasetUrl.defaults()
    expect(
      datasetUrl.diff(before, { ...before, nature: ['realtime'] }).history,
    ).toBe('push')
    expect(datasetUrl.diff(before, { ...before, q: 'bus' }).history).toBe(
      'replace',
    )
    expect(
      datasetUrl.diff(before, { ...before, q: 'bus', page: 2 }).history,
    ).toBe('push')
  })
})
