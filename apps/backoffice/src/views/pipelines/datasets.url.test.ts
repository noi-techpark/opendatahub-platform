import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import { emptyFilter } from '../../components/pipelines/datasets/datasets.ts'
import { datasetFilter, datasetsUrl } from './datasets.url.ts'

describe('the URL of the datasets list', () => {
  it('reads and writes the same link and keeps what is not its own', () => {
    const link =
      'utm_source=mail&q=park&standard=gtfs&nature=realtime&flow=probe&status=failed&paused=1&none=1&sort=next'
    const state = datasetsUrl.read(link)
    expect(datasetFilter(state)).toEqual({
      q: 'park',
      standard: 'gtfs',
      nature: 'realtime',
      flow: 'probe',
      status: 'failed',
      pausedOnly: true,
      withoutFlows: true,
      sort: 'next',
    })
    expect(serialize(datasetsUrl.write(state, link))).toBe(link)
  })

  it('drops what is invalid and writes nothing for the defaults', () => {
    const state = datasetsUrl.read(
      '?nature=weird&status=odd&sort=x&paused=yes&standard=nope',
    )
    expect(datasetFilter(state)).toEqual(emptyFilter())
    expect(serialize(datasetsUrl.write(datasetsUrl.defaults()))).toBe('')
  })

  it('omits the default sort and writes the other', () => {
    const next = datasetsUrl.write({ sort: 'next' })
    expect(serialize(next)).toBe('sort=next')
    expect(serialize(datasetsUrl.write({ sort: 'id' }, next))).toBe('')
  })

  it('writes the paused flag as 1 and takes no other form', () => {
    expect(serialize(datasetsUrl.write({ paused: true }))).toBe('paused=1')
    expect(datasetsUrl.read('?paused=yes').paused).toBe(false)
  })
})
