import { flushPromises } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { fakeClient, ok, problem, withComposable } from '../../test/support.ts'
import { useSearch } from './search.ts'
import { useSchema } from './queries.ts'

const facets = {}

function pages(total: number, size = 2) {
  return (init: unknown) => {
    const cursor = (init as { params: { query: { cursor?: string } } }).params
      .query.cursor
    const start = cursor ? Number(cursor) : 0
    const items = Array.from(
      { length: Math.min(size, total - start) },
      (_, index) => ({
        id: `d${start + index}`,
      }),
    )
    const next = start + size < total ? String(start + size) : undefined
    return ok({ items, facets, total, nextCursor: next })
  }
}

describe('useSearch', () => {
  it('loads the first page and counts the pages from the total', async () => {
    const client = fakeClient({ GET: (_path, init) => pages(45)(init) })
    const { value } = await withComposable(client, () =>
      useSearch(ref({ q: 'x' })),
    )
    expect(value.items.value).toHaveLength(2)
    expect(value.total.value).toBe(45)
    expect(value.pageCount.value).toBe(3)
    expect(value.page.value).toBe(1)
  })

  it('reaches a later page by loading the ones before it, and goes back from memory', async () => {
    const calls: string[] = []
    const client = fakeClient({
      GET: (_path, init) => {
        calls.push(
          (init as { params: { query: { cursor?: string } } }).params.query
            .cursor ?? 'first',
        )
        return pages(45, 20)(init)
      },
    })
    const { value } = await withComposable(client, () => useSearch(ref({})))
    await value.goTo(3)
    expect(value.page.value).toBe(3)
    expect(value.items.value.map((item) => item.id)[0]).toBe('d40')
    await value.goTo(1)
    expect(value.items.value[0]?.id).toBe('d0')
    expect(calls).toEqual(['first', '20', '40'])
  })

  it('stays on the last page there is when asked for one beyond it', async () => {
    const client = fakeClient({ GET: (_path, init) => pages(3, 2)(init) })
    const { value } = await withComposable(client, () => useSearch(ref({})))
    await value.goTo(9)
    expect(value.page.value).toBe(2)
  })

  it('starts again at the first page when the request changes', async () => {
    const client = fakeClient({ GET: (_path, init) => pages(6, 2)(init) })
    const request = ref<Record<string, string>>({})
    const { value } = await withComposable(client, () => useSearch(request))
    await value.goTo(2)
    request.value = { q: 'other' }
    await flushPromises()
    expect(value.page.value).toBe(1)
  })

  it('posts a drawn shape, which does not fit a query string', async () => {
    const seen: string[] = []
    const shape = {
      type: 'Polygon' as const,
      coordinates: [
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
        ],
      ],
    }
    const client = fakeClient({
      GET: () => {
        seen.push('GET')
        return ok({ items: [], facets, total: 0 })
      },
      POST: (path, init) => {
        seen.push(path)
        expect(
          (init as { body: { shape: unknown; limit: number } }).body.shape,
        ).toEqual(shape)
        return ok({ items: [], facets, total: 0 })
      },
    })
    await withComposable(client, () => useSearch(ref({ shape })))
    expect(seen).toEqual(['/v1/datasets/search'])
  })
})

describe('useSchema', () => {
  it('reads a 404 as no schema, not as an error', async () => {
    const client = fakeClient({ GET: () => problem(404, 'no schema') })
    const { value } = await withComposable(client, () => useSchema(ref('a.b')))
    expect(value.data.value).toBeNull()
    expect(value.error.value).toBeNull()
  })
})
