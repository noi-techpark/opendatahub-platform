import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import { queuesUrl } from './queues.url.ts'

describe('the URL of the queues', () => {
  it('opens sorted by the longest queue, every flow shown, refreshing', () => {
    expect(queuesUrl.read('')).toEqual({
      sort: 'queued',
      order: 'desc',
      backlog: false,
      live: true,
    })
    expect(serialize(queuesUrl.write(queuesUrl.defaults()))).toBe('')
  })

  it('reads and writes the same link', () => {
    const link = 'sort=flow&order=asc&backlog=1&live=0'
    const state = queuesUrl.read(link)
    expect(state).toEqual({
      sort: 'flow',
      order: 'asc',
      backlog: true,
      live: false,
    })
    expect(serialize(queuesUrl.write(state))).toBe(link)
  })

  it('drops a column or an order it does not know', () => {
    expect(queuesUrl.read('sort=colour&order=up')).toMatchObject({
      sort: 'queued',
      order: 'desc',
    })
  })
})
