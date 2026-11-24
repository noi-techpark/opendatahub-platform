import { flushPromises } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { fakeClient, ok, problem, withComposable } from '../../test/support.ts'
import { useSchema } from './queries.ts'
import { useSearch } from './search.ts'

const facets = {}

type Init = { params: { query: { cursor?: string } } }

function pages(total: number, size = 2) {
  return (init: unknown) => {
    const cursor = (init as Init).params.query.cursor
    const start = cursor ? Number(cursor) : 0
    const items = Array.from(
      { length: Math.min(size, total - start) },
      (_, index) => ({ id: `d${start + index}` }),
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

  it('opens on the page the URL asks for by loading the ones before it, and goes back from memory', async () => {
    const calls: string[] = []
    const client = fakeClient({
      GET: (_path, init) => {
        calls.push((init as Init).params.query.cursor ?? 'first')
        return pages(45, 20)(init)
      },
    })
    const requested = ref(3)
    const { value } = await withComposable(client, () =>
      useSearch(ref({}), requested),
    )
    await flushPromises()
    expect(value.page.value).toBe(3)
    expect(value.items.value[0]?.id).toBe('d40')
    requested.value = 1
    await flushPromises()
    expect(value.items.value[0]?.id).toBe('d0')
    expect(calls).toEqual(['first', '20', '40'])
  })

  it('stays on the last page there is when asked for one beyond it', async () => {
    const client = fakeClient({ GET: (_path, init) => pages(3, 2)(init) })
    const { value } = await withComposable(client, () =>
      useSearch(ref({}), ref(9)),
    )
    await flushPromises()
    expect(value.page.value).toBe(2)
  })

  it('stops at the last page that loaded when a later one fails, instead of asking forever', async () => {
    let asked = 0
    const client = fakeClient({
      GET: (_path, init) => {
        asked++
        if ((init as Init).params.query.cursor)
          return problem(400, 'bad cursor')
        return ok({ items: [{ id: 'd0' }], facets, total: 90, nextCursor: '1' })
      },
    })
    const { value } = await withComposable(client, () =>
      useSearch(ref({}), ref(4)),
    )
    await flushPromises()
    await flushPromises()
    expect(value.page.value).toBe(1)
    expect(value.items.value[0]?.id).toBe('d0')
    expect(asked).toBeLessThan(6)
  })

  it('stops loading pages for a search that has been replaced', async () => {
    const seen: string[] = []
    const client = fakeClient({
      GET: async (_path, init) => {
        const { q, cursor } = (
          init as { params: { query: Record<string, string> } }
        ).params.query
        seen.push(`${q}:${cursor ?? 'first'}`)
        await new Promise((resolve) => setTimeout(resolve, 5))
        return pages(100, 2)(init)
      },
    })
    const request = ref<Record<string, string>>({ q: 'a' })
    await withComposable(client, () => useSearch(request, ref(40)))
    await new Promise((resolve) => setTimeout(resolve, 30))
    request.value = { q: 'b' }
    await new Promise((resolve) => setTimeout(resolve, 400))
    const before = seen.length
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(seen.length).toBe(before)
    expect(seen.filter((entry) => entry.startsWith('a:')).length).toBeLessThan(
      39,
    )
  })

  it('starts again at the first page when the request changes', async () => {
    const client = fakeClient({ GET: (_path, init) => pages(6, 2)(init) })
    const request = ref<Record<string, string>>({})
    const requested = ref(2)
    const { value } = await withComposable(client, () =>
      useSearch(request, requested),
    )
    await flushPromises()
    expect(value.page.value).toBe(2)
    request.value = { q: 'other' }
    requested.value = 1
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

  it('keeps any other failure an error, so the page can say so and try again', async () => {
    const client = fakeClient({ GET: () => problem(400, 'bad') })
    const { value } = await withComposable(client, () => useSchema(ref('a.b')))
    expect(value.data.value).toBeUndefined()
    expect(value.error.value).not.toBeNull()
  })
})
