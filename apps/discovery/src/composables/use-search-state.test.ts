import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { appPlugins, fakeCatalog } from '../../test/support.ts'
import { useSearchState } from './use-search-state.ts'

async function setup(path: string, language: 'en' | 'it' | 'de' = 'en') {
  const { plugins, router } = appPlugins(fakeCatalog({}), language)
  await router.push(path)
  let search!: ReturnType<typeof useSearchState>
  mount(
    defineComponent({
      setup() {
        search = useSearchState()
        return () => h('div')
      },
    }),
    { global: { plugins } },
  )
  const query = () => router.currentRoute.value.query
  return { search, router, query }
}

const square = 'POLYGON ((11 46, 12 46, 12 47, 11 47, 11 46))'

describe('useSearchState', () => {
  it('turns the URL into a request in the language of the page', async () => {
    const { search } = await setup(
      '/datasets?q=parking&category=mobility',
      'de',
    )
    expect(search.request.value).toMatchObject({
      q: 'parking',
      category: ['mobility'],
      sort: 'relevance',
      lang: 'de',
    })
  })

  it('sends the area of the link as WKT and the box as it is', async () => {
    const { search } = await setup(
      `/datasets?shape=${encodeURIComponent(square)}&bbox=11,46,12,47&from=2020&to=2021-03`,
    )
    expect(search.request.value).toMatchObject({
      shape: square,
      bbox: [11, 46, 12, 47],
      temporal: '2020-01-01/2021-03-31',
    })
  })

  it('writes a change into the URL and keeps the rest, parameters of other tools included', async () => {
    const { search, query } = await setup('/datasets?utm_source=mail&q=bike')
    search.toggle('nature', 'realtime')
    search.setSort('modified')
    await flushPromises()
    expect(query()).toEqual({
      utm_source: 'mail',
      q: 'bike',
      nature: 'realtime',
      sort: 'modified',
    })
    search.toggle('nature', 'realtime')
    await flushPromises()
    expect(query().nature).toBeUndefined()
  })

  it('shows a change at once, before the URL has it', async () => {
    const { search, query } = await setup('/datasets')
    search.toggle('category', 'mobility', true)
    expect(search.state.value.facets.category).toEqual(['mobility'])
    expect(search.activeCount.value).toBe(1)
    await flushPromises()
    expect(query().category).toBe('mobility')
  })

  it('starts again at the first page when the search changes, and keeps the page for a page', async () => {
    const { search, query } = await setup('/datasets?q=bike&page=3')
    expect(search.state.value.page).toBe(3)
    search.setPage(4)
    await flushPromises()
    expect(query()).toEqual({ q: 'bike', page: '4' })
    search.toggle('nature', 'realtime')
    await flushPromises()
    expect(query().page).toBeUndefined()
    expect(search.state.value.page).toBe(1)
  })

  it('adds a history entry for a submitted search, a filter, a sort and a page, so Back undoes each', async () => {
    const { search, router, query } = await setup('/datasets')
    search.setQuery(' bike ')
    await flushPromises()
    search.toggle('category', 'mobility', true)
    await flushPromises()
    search.setSort('title')
    await flushPromises()
    search.setPage(2)
    await flushPromises()
    expect(query()).toEqual({
      q: 'bike',
      category: 'mobility',
      sort: 'title',
      page: '2',
    })
    const steps = [
      { q: 'bike', category: 'mobility', sort: 'title' },
      { q: 'bike', category: 'mobility' },
      { q: 'bike' },
      {},
    ]
    for (const expected of steps) {
      router.back()
      await flushPromises()
      expect(query()).toEqual(expected)
      expect(search.state.value.q).toBe(expected.q ?? '')
    }
    router.forward()
    await flushPromises()
    expect(search.state.value.q).toBe('bike')
  })

  it('replaces the entry for a correction of the page', async () => {
    const { search, router, query } = await setup('/datasets?q=bike')
    search.setPage(9)
    await flushPromises()
    search.correctPage(3)
    await flushPromises()
    expect(query().page).toBe('3')
    router.back()
    await flushPromises()
    expect(query()).toEqual({ q: 'bike' })
  })

  it('takes the filters off in one step and keeps the text and the order', async () => {
    const { search, router, query } = await setup(
      '/datasets?q=x&sort=title&category=mobility&category=tourism&closed=true&from=2020&page=2',
    )
    search.clearFilters()
    await flushPromises()
    expect(query()).toEqual({ q: 'x', sort: 'title' })
    router.back()
    await flushPromises()
    expect(query().category).toEqual(['mobility', 'tourism'])
    expect(query().page).toBe('2')
  })

  it('takes a drawn area as WKT into the URL and out of it', async () => {
    const { search, query } = await setup('/datasets')
    search.setShape(square)
    await flushPromises()
    expect(query().shape).toBe('POLYGON((11 46,12 46,12 47,11 47,11 46))')
    expect(search.state.value.shape).toBe(square)
    search.setShape(undefined)
    await flushPromises()
    expect(query().shape).toBeUndefined()
  })

  it('drops an invalid value from the state and leaves the URL as it is until the next change', async () => {
    const { search, query } = await setup(
      '/datasets?page=abc&sort=nonsense&q=a',
    )
    expect(search.state.value.page).toBe(1)
    expect(search.state.value.sort).toBeUndefined()
    expect(query().page).toBe('abc')
    search.toggle('nature', 'archive', true)
    await flushPromises()
    expect(query()).toEqual({
      page: 'abc',
      sort: 'nonsense',
      q: 'a',
      nature: 'archive',
    })
  })

  it('refuses a write over the size of a link and says so', async () => {
    const licenses = Array.from(
      { length: 90 },
      (_, index) =>
        `license=${String(index).padStart(3, '0')}${'x'.repeat(96)}`,
    )
    const { search, query } = await setup(`/datasets?${licenses.join('&')}`)
    expect(search.overflow.value).toBe(false)
    const before = query()
    search.toggle('category', 'mobility', true)
    await flushPromises()
    expect(search.overflow.value).toBe(true)
    expect(query()).toEqual(before)
  })
})
