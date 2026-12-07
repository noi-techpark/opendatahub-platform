import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import { datasetUrl } from './dataset.url.ts'

describe('the URL of a dataset', () => {
  it('reads and writes the words that narrow the rows', () => {
    const state = datasetUrl.read('?q=occupied%20places&utm_source=mail')
    expect(state.q).toBe('occupied places')
    expect(
      serialize(
        datasetUrl.write(state, '?utm_source=mail&q=occupied%20places'),
      ),
    ).toBe('utm_source=mail&q=occupied+places')
  })

  it('omits an empty filter and replaces the entry while typing', () => {
    expect(serialize(datasetUrl.write(datasetUrl.defaults()))).toBe('')
    expect(
      datasetUrl.diff(datasetUrl.defaults(), {
        ...datasetUrl.defaults(),
        q: 'a',
      }).history,
    ).toBe('replace')
  })

  it('drops a text over its length', () => {
    expect(datasetUrl.read(`?q=${'a'.repeat(501)}`).q).toBe('')
  })

  it('carries the open field and the two filters of the schema tab, pushing an entry for each', () => {
    const state = datasetUrl.read('?q=x&field=a.b[]&empty=hide&deprecated=hide')
    expect(state).toMatchObject({
      q: 'x',
      field: 'a.b[]',
      empty: 'hide',
      deprecated: 'hide',
    })
    expect(serialize(datasetUrl.write(state))).toBe(
      'q=x&field=a.b%5B%5D&empty=hide&deprecated=hide',
    )
    const base = datasetUrl.defaults()
    for (const change of [
      { field: 'a' },
      { empty: 'hide' as const },
      { deprecated: 'hide' as const },
    ]) {
      expect(datasetUrl.diff(base, { ...base, ...change }).history).toBe('push')
    }
  })

  it('drops a filter value it does not know', () => {
    const state = datasetUrl.read('?empty=show&deprecated=1')
    expect(state.empty).toBeUndefined()
    expect(state.deprecated).toBeUndefined()
  })
})
