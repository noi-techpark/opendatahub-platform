import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import { bindingsFilter, bindingsUrl } from './bindings.url.ts'

describe('the URL of the bindings list', () => {
  it('reads and writes the same link and keeps what is not its own', () => {
    const link =
      'utm_source=mail&q=museums&flow=content&flow=probe&scope=rule&paused=1&status=failed&status=running'
    const state = bindingsUrl.read(link)
    expect(bindingsFilter(state)).toEqual({
      q: 'museums',
      flows: ['content', 'probe'],
      scope: 'rule',
      paused: true,
      status: ['failed', 'running'],
    })
    expect(serialize(bindingsUrl.write(state, link))).toBe(link)
  })

  it('reads a single flow and drops what is invalid', () => {
    expect(bindingsUrl.read('?flow=content').flow).toEqual(['content'])
    const state = bindingsUrl.read(
      '?scope=x&paused=yes&status=bogus&status=failed',
    )
    expect(bindingsFilter(state)).toEqual({
      q: '',
      flows: [],
      scope: '',
      paused: false,
      status: ['failed'],
    })
  })

  it('writes nothing for the defaults and the paused flag as 1 only', () => {
    expect(serialize(bindingsUrl.write(bindingsUrl.defaults()))).toBe('')
    expect(serialize(bindingsUrl.write({ paused: true }))).toBe('paused=1')
    expect(serialize(bindingsUrl.write({ paused: false }, 'paused=1'))).toBe('')
  })

  it('empties a repeated list by removing it', () => {
    expect(
      serialize(bindingsUrl.write({ flow: [] }, 'flow=a&flow=b&q=x')),
    ).toBe('q=x')
  })
})
