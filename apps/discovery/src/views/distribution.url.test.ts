import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import { distributionUrl } from './distribution.url.ts'

describe('the URL of a distribution', () => {
  it('reads and writes the words that narrow the rows', () => {
    const state = distributionUrl.read('?q=occupied%20places&utm_source=mail')
    expect(state.q).toBe('occupied places')
    expect(
      serialize(
        distributionUrl.write(state, '?utm_source=mail&q=occupied%20places'),
      ),
    ).toBe('utm_source=mail&q=occupied+places')
  })

  it('omits an empty filter and replaces the entry while typing', () => {
    expect(serialize(distributionUrl.write(distributionUrl.defaults()))).toBe(
      '',
    )
    expect(
      distributionUrl.diff(distributionUrl.defaults(), { q: 'a' }).history,
    ).toBe('replace')
  })

  it('drops a text over its length', () => {
    expect(distributionUrl.read(`?q=${'a'.repeat(501)}`).q).toBe('')
  })
})
