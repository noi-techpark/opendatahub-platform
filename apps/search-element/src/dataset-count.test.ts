import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  defaultApiUrl,
  fetchDatasetTotal,
  resolveApiUrl,
} from './dataset-count.ts'

afterEach(() => vi.unstubAllGlobals())

describe('resolveApiUrl', () => {
  it('is the production catalog when the host names none', () => {
    expect(resolveApiUrl(undefined)).toBe(defaultApiUrl)
    expect(resolveApiUrl('')).toBe(defaultApiUrl)
  })

  it('takes an http or https URL without a trailing slash, query or fragment', () => {
    expect(resolveApiUrl('http://catalog.localhost:8800/')).toBe(
      'http://catalog.localhost:8800',
    )
    expect(resolveApiUrl('https://a.example/api/?x=1#y')).toBe(
      'https://a.example/api',
    )
  })

  it('is nothing for what is not an http(s) URL', () => {
    for (const value of ['not a url', 'javascript:alert(1)', 'data:text/x,1']) {
      expect(resolveApiUrl(value)).toBeUndefined()
    }
  })
})

describe('fetchDatasetTotal', () => {
  function answer(response: Response) {
    const fetcher = vi.fn(async () => response)
    vi.stubGlobal('fetch', fetcher)
    return fetcher
  }

  it('asks for one dataset and reads the total', async () => {
    const fetcher = answer(
      Response.json({ items: [], total: 37, totalPages: 37 }),
    )
    expect(await fetchDatasetTotal('https://c.example')).toBe(37)
    const request = (fetcher.mock.calls as unknown as [Request][])[0]![0]
    expect(request.url).toBe('https://c.example/v1/datasets?pagesize=1')
  })

  it('is undefined when the catalog answers with an error', async () => {
    answer(new Response('{}', { status: 500 }))
    expect(await fetchDatasetTotal('https://c.example')).toBeUndefined()
  })

  it('is undefined when the request fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )
    expect(await fetchDatasetTotal('https://c.example')).toBeUndefined()
  })
})
