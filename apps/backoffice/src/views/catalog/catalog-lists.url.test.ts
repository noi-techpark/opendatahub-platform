import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import { collectionsUrl } from './collections.url.ts'
import { datasetsUrl } from './datasets.url.ts'
import { datasetNewUrl } from './dataset-edit.url.ts'

describe('the URL of the collections list', () => {
  it('reads and writes the same link and keeps what is not its own', () => {
    const link = 'utm_source=mail&q=bike'
    const state = collectionsUrl.read(link)
    expect(state).toEqual({ q: 'bike', page: 1, pagesize: '50' })
    expect(serialize(collectionsUrl.write(state, link))).toBe(link)
    expect(serialize(collectionsUrl.write(collectionsUrl.defaults()))).toBe('')
  })
})

describe('the paging of a list in the address', () => {
  it('writes the page and page size and leaves them out at their defaults', () => {
    const link = 'q=bike&page=3&pagesize=100'
    const state = collectionsUrl.read(link)
    expect(state).toMatchObject({ page: 3, pagesize: '100' })
    expect(serialize(collectionsUrl.write(state))).toBe(link)
    expect(serialize(collectionsUrl.write({ page: 1, pagesize: '50' }))).toBe(
      '',
    )
  })

  it('reads a page or page size that is not valid as the default', () => {
    expect(collectionsUrl.read('?page=0&pagesize=7')).toMatchObject({
      page: 1,
      pagesize: '50',
    })
    expect(collectionsUrl.read('?page=abc')).toMatchObject({ page: 1 })
  })
})

describe('the URL of the datasets list', () => {
  it('reads and writes the same link and keeps what is not its own', () => {
    const link = 'utm_source=mail&collection=bike-sharing'
    const state = datasetsUrl.read(link)
    expect(state).toEqual({
      collection: 'bike-sharing',
      page: 1,
      pagesize: '50',
    })
    expect(serialize(datasetsUrl.write(state, link))).toBe(link)
    expect(serialize(datasetsUrl.write(datasetsUrl.defaults()))).toBe('')
  })
})

describe('the URL of the new dataset page', () => {
  it('reads the collection it starts under', () => {
    expect(datasetNewUrl.read('?collection=bike-sharing')).toEqual({
      collection: 'bike-sharing',
    })
    expect(datasetNewUrl.read('')).toEqual({ collection: '' })
  })
})
