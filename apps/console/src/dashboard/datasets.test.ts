import { describe, expect, it, vi } from 'vitest'
import { loadMapDatasets, parseMapDatasets } from './datasets.ts'

const item = (id: string, titles: Record<string, string>, preview = true) => ({
  id,
  detail: Object.fromEntries(
    Object.entries(titles).map(([l, title]) => [l, { title }]),
  ),
  ...(preview ? { preview: { tiles: 'x' } } : {}),
})

describe('parseMapDatasets', () => {
  it('lists the datasets that can be drawn, titled in the language with English as fallback', () => {
    const body = {
      items: [
        item('museums', { en: 'Museums', it: 'Musei' }),
        item('air-quality', { en: 'Air quality' }),
        item('no-tiles', { en: 'No tiles' }, false),
      ],
    }
    expect(parseMapDatasets(body, 'it')).toEqual([
      { id: 'museums', title: 'Musei' },
      { id: 'air-quality', title: 'Air quality' },
    ])
  })

  it.each([[null], [{}], [{ items: 'x' }], [{ items: [null, 3, { id: 4 }] }]])(
    'gives nothing for %j',
    (body) => {
      expect(parseMapDatasets(body, 'en')).toEqual([])
    },
  )

  it('falls back to the id when a dataset has no title', () => {
    expect(parseMapDatasets({ items: [item('a', {})] }, 'en')).toEqual([
      { id: 'a', title: 'a' },
    ])
  })
})

describe('loadMapDatasets', () => {
  it('reads the geographic datasets of the catalogue API', async () => {
    const get = vi.fn<(url: string) => Promise<Response>>(async () =>
      Response.json({ items: [item('a', { en: 'A' })] }),
    )
    const list = await loadMapDatasets(
      'https://catalog.example/',
      'en',
      'mobility',
      get,
    )
    expect(list).toEqual([{ id: 'a', title: 'A' }])
    const url = new URL(get.mock.calls[0]![0])
    expect(url.origin + url.pathname).toBe(
      'https://catalog.example/v1/datasets',
    )
    expect(url.searchParams.get('geospatial')).toBe('true')
    expect(url.searchParams.get('category')).toBe('mobility')
    expect(url.searchParams.get('pagenumber')).toBe('1')
    expect(url.searchParams.get('pagesize')).toBe('50')
    expect(url.searchParams.has('limit')).toBe(false)
  })

  it('fails on an error answer', async () => {
    await expect(
      loadMapDatasets(
        'https://c.example',
        'en',
        '',
        async () => new Response('x', { status: 500 }),
      ),
    ).rejects.toThrow('500')
  })
})
