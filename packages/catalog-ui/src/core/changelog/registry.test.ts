import { describe, expect, it } from 'vitest'
import { fakeClient, ok, problem } from '../../../test/support.ts'
import { loadSubjectOptions } from '../index.ts'

describe('loadSubjectOptions', () => {
  it('reads every page of the paged lists and names each record in the language', async () => {
    const asked: [string, unknown][] = []
    const client = fakeClient({
      GET: (path, init) => {
        asked.push([path, (init as { params?: unknown }).params])
        if (path === '/v1/collections') {
          const page = (init as { params: { query: { pagenumber: number } } })
            .params.query.pagenumber
          return ok({
            items: [
              {
                id: `d${page}`,
                detail: {
                  en: { title: `Collection ${page}` },
                  it: { title: `Collection IT ${page}` },
                },
              },
            ],
            totalPages: 2,
          })
        }
        if (path === '/v1/providers')
          return ok({ items: [{ id: 'a22', name: 'A22' }] })
        return ok({ items: [] })
      },
    })
    const registry = await loadSubjectOptions(
      client,
      ['provider', 'collection'],
      'it',
    )
    expect(registry.unavailable).toEqual([])
    expect(registry.options).toEqual([
      { key: 'provider:a22', type: 'provider', id: 'a22', name: 'A22' },
      {
        key: 'collection:d1',
        type: 'collection',
        id: 'd1',
        name: 'Collection IT 1',
      },
      {
        key: 'collection:d2',
        type: 'collection',
        id: 'd2',
        name: 'Collection IT 2',
      },
    ])
    expect(asked.filter(([path]) => path === '/v1/collections')).toHaveLength(2)
  })

  it('keeps the lists that load when another fails', async () => {
    const client = fakeClient({
      GET: (path) =>
        path === '/v1/tools'
          ? problem(502, 'down')
          : ok({ items: [{ id: 'a22', name: 'A22' }] }),
    })
    const registry = await loadSubjectOptions(
      client,
      ['tool', 'provider'],
      'en',
    )
    expect(registry).toEqual({
      options: [
        { key: 'provider:a22', type: 'provider', id: 'a22', name: 'A22' },
      ],
      unavailable: ['tool'],
    })
  })
})
