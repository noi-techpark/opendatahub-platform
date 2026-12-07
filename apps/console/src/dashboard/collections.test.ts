import { describe, expect, it, vi } from 'vitest'
import {
  loadMapCollections,
  maxPages,
  parseMapCollections,
} from './collections.ts'

const item = (id: string, titles: Record<string, string>, preview = true) => ({
  id,
  detail: Object.fromEntries(
    Object.entries(titles).map(([l, title]) => [l, { title }]),
  ),
  ...(preview ? { preview: { tiles: 'x' } } : {}),
})

describe('parseMapCollections', () => {
  it('lists the collections that can be drawn, titled in the language with English as fallback', () => {
    const body = {
      items: [
        item('museums', { en: 'Museums', it: 'Musei' }),
        item('air-quality', { en: 'Air quality' }),
        item('no-tiles', { en: 'No tiles' }, false),
      ],
    }
    expect(parseMapCollections(body, 'it')).toEqual([
      { id: 'museums', title: 'Musei' },
      { id: 'air-quality', title: 'Air quality' },
    ])
  })

  it.each([[null], [{}], [{ items: 'x' }], [{ items: [null, 3, { id: 4 }] }]])(
    'gives nothing for %j',
    (body) => {
      expect(parseMapCollections(body, 'en')).toEqual([])
    },
  )

  it('falls back to the id when a collection has no title', () => {
    expect(parseMapCollections({ items: [item('a', {})] }, 'en')).toEqual([
      { id: 'a', title: 'a' },
    ])
  })
})

describe('loadMapCollections', () => {
  it('reads the geographic collections of the catalogue API', async () => {
    const get = vi.fn<(url: string) => Promise<Response>>(async () =>
      Response.json({ items: [item('a', { en: 'A' })] }),
    )
    const list = await loadMapCollections(
      'https://catalog.example/',
      'en',
      'mobility',
      get,
    )
    expect(list).toEqual([{ id: 'a', title: 'A' }])
    const url = new URL(get.mock.calls[0]![0])
    expect(url.origin + url.pathname).toBe(
      'https://catalog.example/v1/collections',
    )
    expect(url.searchParams.get('geospatial')).toBe('true')
    expect(url.searchParams.get('category')).toBe('mobility')
    expect(url.searchParams.get('pagenumber')).toBe('1')
    expect(url.searchParams.get('pagesize')).toBe('50')
    expect(url.searchParams.has('limit')).toBe(false)
  })

  it('reads every page up to the last, by number, and lists the collections of all of them', async () => {
    const get = vi.fn<(url: string) => Promise<Response>>(async (url) => {
      const page = Number(new URL(url).searchParams.get('pagenumber'))
      return Response.json({
        items: [item(`d${page}`, { en: `D${page}` })],
        totalPages: 3,
      })
    })
    const list = await loadMapCollections('https://c.example', 'en', '', get)
    expect(list.map((entry) => entry.id)).toEqual(['d1', 'd2', 'd3'])
    expect(
      get.mock.calls.map(([url]) =>
        new URL(url).searchParams.get('pagenumber'),
      ),
    ).toEqual(['1', '2', '3'])
  })

  it('reads no more pages than the map element does', async () => {
    const get = vi.fn<(url: string) => Promise<Response>>(async () =>
      Response.json({ items: [], totalPages: 99 }),
    )
    await loadMapCollections('https://c.example', 'en', '', get)
    expect(get).toHaveBeenCalledTimes(maxPages)
    expect(maxPages).toBe(4)
  })

  it('fails on an error answer', async () => {
    await expect(
      loadMapCollections(
        'https://c.example',
        'en',
        '',
        async () => new Response('x', { status: 500 }),
      ),
    ).rejects.toThrow('500')
  })
})
