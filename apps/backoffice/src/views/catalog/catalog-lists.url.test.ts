import { serialize } from '@odh/design-system/url-state'
import { describe, expect, it } from 'vitest'
import { datasetsUrl } from './datasets.url.ts'
import { distributionsUrl } from './distributions.url.ts'
import { distributionNewUrl } from './distribution-edit.url.ts'

describe('the URL of the datasets list', () => {
  it('reads and writes the same link and keeps what is not its own', () => {
    const link = 'utm_source=mail&q=bike'
    const state = datasetsUrl.read(link)
    expect(state).toEqual({ q: 'bike' })
    expect(serialize(datasetsUrl.write(state, link))).toBe(link)
    expect(serialize(datasetsUrl.write(datasetsUrl.defaults()))).toBe('')
  })
})

describe('the URL of the distributions list', () => {
  it('reads and writes the same link and keeps what is not its own', () => {
    const link = 'utm_source=mail&dataset=bike-sharing'
    const state = distributionsUrl.read(link)
    expect(state).toEqual({ dataset: 'bike-sharing' })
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
