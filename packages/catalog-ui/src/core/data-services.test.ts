import { describe, expect, it } from 'vitest'
import { summaryOf } from './data-services.ts'
import type { DataService } from './types.ts'

const service: DataService = {
  id: 'content-api',
  detail: {
    en: { title: 'Content API', description: 'Records.' },
    de: { title: 'Content-API' },
  },
  hasLanguage: ['en', 'de'],
  endpointURL: 'https://api.example/v1',
  endpointDescription: 'https://api.example/apispec',
  authentication: 'optional',
  documentation: 'https://docs.example/api',
  maxPageSize: 50,
  servesCollections: ['sample'],
}

describe('summaryOf', () => {
  it('keeps what a collection embeds of a service, with the titles of the languages it has', () => {
    expect(summaryOf(service)).toEqual({
      id: 'content-api',
      title: { en: 'Content API', de: 'Content-API' },
      endpointURL: 'https://api.example/v1',
      endpointDescription: 'https://api.example/apispec',
      authentication: 'optional',
      documentation: 'https://docs.example/api',
      maxPageSize: 50,
    })
  })

  it('leaves out what the service does not have', () => {
    const bare = summaryOf({
      id: 'x',
      detail: { en: { title: 'X' } },
      hasLanguage: ['en'],
      endpointURL: 'https://api.example',
      authentication: 'none',
      servesCollections: [],
    })
    expect(bare).toEqual({
      id: 'x',
      title: { en: 'X' },
      endpointURL: 'https://api.example',
      authentication: 'none',
    })
  })
})
