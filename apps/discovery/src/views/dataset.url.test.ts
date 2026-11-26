import { serialize } from '@odh/design-system/url-state'
import { describe, expect, it } from 'vitest'
import { datasetUrl } from './dataset.url.ts'

describe('the URL of a dataset', () => {
  it('reads and writes the data type of the table', () => {
    const state = datasetUrl.read('?nature=archive&utm_source=mail')
    expect(state.nature).toBe('archive')
    expect(
      serialize(datasetUrl.write(state, '?utm_source=mail&nature=archive')),
    ).toBe('utm_source=mail&nature=archive')
  })

  it('drops a type the catalog does not know and writes nothing for all of them', () => {
    expect(datasetUrl.read('?nature=live').nature).toBeUndefined()
    expect(serialize(datasetUrl.write(datasetUrl.defaults()))).toBe('')
    expect(
      serialize(datasetUrl.write({ nature: undefined }, '?nature=static')),
    ).toBe('')
  })

  it('pushes a history entry for a change of type', () => {
    expect(
      datasetUrl.diff(datasetUrl.defaults(), { nature: 'realtime' }).history,
    ).toBe('push')
  })
})
