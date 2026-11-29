import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import { emptyFilter } from '../../components/pipelines/distributions/distributions.ts'
import { distributionFilter, distributionsUrl } from './distributions.url.ts'

describe('the URL of the distributions list', () => {
  it('reads and writes the same link and keeps what is not its own', () => {
    const link =
      'utm_source=mail&q=park&standard=gtfs&nature=realtime&flow=probe&status=failed&paused=1&none=1&sort=next'
    const state = distributionsUrl.read(link)
    expect(distributionFilter(state)).toEqual({
      q: 'park',
      standard: 'gtfs',
      nature: 'realtime',
      flow: 'probe',
      status: 'failed',
      pausedOnly: true,
      withoutFlows: true,
      sort: 'next',
    })
    expect(serialize(distributionsUrl.write(state, link))).toBe(link)
  })

  it('drops what is invalid and writes nothing for the defaults', () => {
    const state = distributionsUrl.read(
      '?nature=weird&status=odd&sort=x&paused=yes&standard=nope',
    )
    expect(distributionFilter(state)).toEqual(emptyFilter())
    expect(serialize(distributionsUrl.write(distributionsUrl.defaults()))).toBe(
      '',
    )
  })

  it('omits the default sort and writes the other', () => {
    const next = distributionsUrl.write({ sort: 'next' })
    expect(serialize(next)).toBe('sort=next')
    expect(serialize(distributionsUrl.write({ sort: 'id' }, next))).toBe('')
  })

  it('writes the paused flag as 1 and takes no other form', () => {
    expect(serialize(distributionsUrl.write({ paused: true }))).toBe('paused=1')
    expect(distributionsUrl.read('?paused=yes').paused).toBe(false)
  })
})
