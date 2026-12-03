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
      distributionUrl.diff(distributionUrl.defaults(), {
        ...distributionUrl.defaults(),
        q: 'a',
      }).history,
    ).toBe('replace')
  })

  it('drops a text over its length', () => {
    expect(distributionUrl.read(`?q=${'a'.repeat(501)}`).q).toBe('')
  })

  it('carries the open field and the two filters of the schema tab, pushing an entry for each', () => {
    const state = distributionUrl.read(
      '?q=x&field=a.b[]&empty=hide&deprecated=hide',
    )
    expect(state).toMatchObject({
      q: 'x',
      field: 'a.b[]',
      empty: 'hide',
      deprecated: 'hide',
    })
    expect(serialize(distributionUrl.write(state))).toBe(
      'q=x&field=a.b%5B%5D&empty=hide&deprecated=hide',
    )
    const base = distributionUrl.defaults()
    for (const change of [
      { field: 'a' },
      { empty: 'hide' as const },
      { deprecated: 'hide' as const },
    ]) {
      expect(distributionUrl.diff(base, { ...base, ...change }).history).toBe(
        'push',
      )
    }
  })

  it('drops a filter value it does not know', () => {
    const state = distributionUrl.read('?empty=show&deprecated=1')
    expect(state.empty).toBeUndefined()
    expect(state.deprecated).toBeUndefined()
  })
})
