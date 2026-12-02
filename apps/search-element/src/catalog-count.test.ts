import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  defaultApiUrl,
  fetchCatalogTotals,
  resolveApiUrl,
} from './catalog-count.ts'

afterEach(() => vi.unstubAllGlobals())

describe('resolveApiUrl', () => {
  it('is the default catalog of the build when the host names none', () => {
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

describe('fetchCatalogTotals', () => {
  function answer(respond: (url: string) => Response) {
    const fetcher = vi.fn(async (request: Request) => respond(request.url))
    vi.stubGlobal('fetch', fetcher)
    return fetcher
  }
  const totals = (url: string) =>
    Response.json({ items: [], total: url.includes('/datasets') ? 37 : 412 })

  it('asks for one dataset and one distribution and reads both totals', async () => {
    const fetcher = answer(totals)
    expect(await fetchCatalogTotals('https://c.example')).toEqual({
      datasets: 37,
      distributions: 412,
    })
    const urls = (fetcher.mock.calls as unknown as [Request][]).map(
      ([r]) => r.url,
    )
    expect(urls.sort()).toEqual([
      'https://c.example/v1/datasets?pagesize=1',
      'https://c.example/v1/distributions?pagesize=1',
    ])
  })

  it('is undefined when either list answers with an error', async () => {
    answer((url) =>
      url.includes('/distributions')
        ? new Response('{}', { status: 500 })
        : totals(url),
    )
    expect(await fetchCatalogTotals('https://c.example')).toBeUndefined()
  })

  it('is undefined when the request fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )
    expect(await fetchCatalogTotals('https://c.example')).toBeUndefined()
  })
})
