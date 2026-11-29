import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import { datasetsUrl } from './datasets.url.ts'
import { distributionsUrl } from './distributions.url.ts'
import { distributionNewUrl } from './distribution-edit.url.ts'

describe('the URL of the datasets list', () => {
  it('reads and writes the same link and keeps what is not its own', () => {
    const link = 'utm_source=mail&q=bike'
    const state = datasetsUrl.read(link)
    expect(state).toEqual({ q: 'bike', page: 1, pagesize: '50' })
    expect(serialize(datasetsUrl.write(state, link))).toBe(link)
    expect(serialize(datasetsUrl.write(datasetsUrl.defaults()))).toBe('')
  })
})

describe('the paging of a list in the address', () => {
  it('writes the page and page size and leaves them out at their defaults', () => {
    const link = 'q=bike&page=3&pagesize=100'
    const state = datasetsUrl.read(link)
    expect(state).toMatchObject({ page: 3, pagesize: '100' })
    expect(serialize(datasetsUrl.write(state))).toBe(link)
    expect(serialize(datasetsUrl.write({ page: 1, pagesize: '50' }))).toBe('')
  })

  it('reads a page or page size that is not valid as the default', () => {
    expect(datasetsUrl.read('?page=0&pagesize=7')).toMatchObject({
      page: 1,
      pagesize: '50',
    })
    expect(datasetsUrl.read('?page=abc')).toMatchObject({ page: 1 })
  })
})

describe('the URL of the distributions list', () => {
  it('reads and writes the same link and keeps what is not its own', () => {
    const link = 'utm_source=mail&dataset=bike-sharing'
    const state = distributionsUrl.read(link)
    expect(state).toEqual({
      dataset: 'bike-sharing',
      page: 1,
      pagesize: '50',
    })
    expect(serialize(distributionsUrl.write(state, link))).toBe(link)
    expect(serialize(distributionsUrl.write(distributionsUrl.defaults()))).toBe(
      '',
    )
  })
})

describe('the URL of the new distribution page', () => {
  it('reads the dataset it starts under', () => {
    expect(distributionNewUrl.read('?dataset=bike-sharing')).toEqual({
      dataset: 'bike-sharing',
    })
    expect(distributionNewUrl.read('')).toEqual({ dataset: '' })
  })
})
