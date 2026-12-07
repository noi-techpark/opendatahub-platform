import { flushPromises } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { fakeClient, ok, problem, withComposable } from '../../test/support.ts'
import { useSchema } from './queries.ts'
import { pageSize, useSearch } from './search.ts'

type Init = { params: { query: Record<string, unknown> } }

function list(total: number) {
  return (init: unknown) => {
    const { pagenumber = 1 } = (init as Init).params.query as {
      pagenumber?: number
    }
    const start = (pagenumber - 1) * pageSize
    const items = Array.from(
      { length: Math.max(0, Math.min(pageSize, total - start)) },
      (_, index) => ({ id: `d${start + index}` }),
    )
    return ok({
      items,
      total,
      totalPages: Math.ceil(total / pageSize),
      pagenumber,
      pagesize: pageSize,
    })
  }
}

function counts() {
  return ok({ category: [{ value: 'mobility', count: 3 }] })
}

function collection(total: number, seen: string[] = []) {
  return fakeClient({
    GET: (path, init) => {
      seen.push(path)
      return path === '/v1/collections/facets' ? counts() : list(total)(init)
    },
  })
}

describe('useSearch', () => {
  it('loads the page asked for and counts the pages from the response', async () => {
    const { value } = await withComposable(collection(45), () =>
      useSearch(ref({ q: 'x' }), ref(3)),
    )
    expect(value.items.value.map((item) => item.id)).toEqual([
      'd40',
      'd41',
      'd42',
      'd43',
      'd44',
    ])
    expect(value.total.value).toBe(45)
    expect(value.pageCount.value).toBe(3)
  })

  it('sends the page and the page size, and no cursor or limit', async () => {
    const queries: Record<string, unknown>[] = []
    const client = fakeClient({
      GET: (path, init) => {
        if (path === '/v1/collections')
          queries.push((init as Init).params.query)
        return path === '/v1/collections/facets' ? counts() : list(45)(init)
      },
    })
    await withComposable(client, () => useSearch(ref({ q: 'x' }), ref(2)))
    expect(queries).toEqual([{ q: 'x', pagenumber: 2, pagesize: pageSize }])
  })

  it('asks the list and the facets together, the facets without order, language or page', async () => {
    const queries: Record<string, Record<string, unknown>> = {}
    const client = fakeClient({
      GET: (path, init) => {
        queries[path] = (init as Init).params.query
        return path === '/v1/collections/facets' ? counts() : list(45)(init)
      },
    })
    const { value } = await withComposable(client, () =>
      useSearch(ref({ q: 'x', sort: 'title', lang: 'en' }), ref(2)),
    )
    expect(queries['/v1/collections/facets']).toEqual({ q: 'x' })
    expect(value.facets.value).toEqual({
      category: [{ value: 'mobility', count: 3 }],
    })
  })

  it('keeps the facets when only the page changes', async () => {
    const seen: string[] = []
    const page = ref(1)
    await withComposable(collection(45, seen), () => useSearch(ref({}), page))
    page.value = 2
    await flushPromises()
    expect(seen.filter((path) => path === '/v1/collections')).toHaveLength(2)
    expect(
      seen.filter((path) => path === '/v1/collections/facets'),
    ).toHaveLength(1)
  })

  it('answers a page past the last with no items and the real page count', async () => {
    const { value } = await withComposable(collection(3), () =>
      useSearch(ref({}), ref(9)),
    )
    expect(value.items.value).toEqual([])
    expect(value.pageCount.value).toBe(1)
  })

  it('sends a drawn shape in the query of the GET', async () => {
    const shape = 'POLYGON ((0 0, 1 0, 1 1, 0 0))'
    const seen: Record<string, unknown>[] = []
    const client = fakeClient({
      GET: (path, init) => {
        seen.push((init as Init).params.query)
        return path === '/v1/collections/facets' ? counts() : list(0)(init)
      },
    })
    await withComposable(client, () => useSearch(ref({ shape }), ref(1)))
    expect(seen.map((query) => query.shape)).toEqual([shape, shape])
  })

  it('reports a failed list as an error', async () => {
    const client = fakeClient({ GET: () => problem(400, 'bad shape') })
    const { value } = await withComposable(client, () =>
      useSearch(ref({}), ref(1)),
    )
    expect(value.query.error.value).not.toBeNull()
  })
})

describe('useSchema', () => {
  it('reads a 404 as no schema, not as an error', async () => {
    const client = fakeClient({ GET: () => problem(404, 'no schema') })
    const { value } = await withComposable(client, () => useSchema(ref('a.b')))
    expect(value.data.value).toBeNull()
    expect(value.error.value).toBeNull()
  })

  it('keeps any other failure an error, so the page can say so and try again', async () => {
    const client = fakeClient({ GET: () => problem(400, 'bad') })
    const { value } = await withComposable(client, () => useSchema(ref('a.b')))
    expect(value.data.value).toBeUndefined()
    expect(value.error.value).not.toBeNull()
  })
})
