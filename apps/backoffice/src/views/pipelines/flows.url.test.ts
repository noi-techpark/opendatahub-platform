import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import { flowsUrl } from './flows.url.ts'

describe('the URL of the flows list', () => {
  it('reads and writes the same link and keeps what is not its own', () => {
    const link = 'utm_source=mail&q=content&paused=1&inactive=1'
    const state = flowsUrl.read(link)
    expect(state).toEqual({ q: 'content', paused: true, inactive: true })
    expect(serialize(flowsUrl.write(state, link))).toBe(link)
  })

  it('drops what is invalid and writes nothing for the defaults', () => {
    expect(flowsUrl.read('?paused=yes&inactive=true')).toEqual({
      q: '',
      paused: false,
      inactive: false,
    })
    expect(serialize(flowsUrl.write(flowsUrl.defaults()))).toBe('')
  })

  it('writes a flag as 1 and removes it when it goes off', () => {
    const on = flowsUrl.write({ paused: true })
    expect(serialize(on)).toBe('paused=1')
    expect(serialize(flowsUrl.write({ paused: false }, on))).toBe('')
  })
})
