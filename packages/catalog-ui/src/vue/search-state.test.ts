import { createLocale } from '@opendatahub/i18n'
import { createI18nPlugin } from '@opendatahub/i18n/vue'
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useSearchState } from './search-state.ts'

async function setup(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/datasets', component: { render: () => h('div') } }],
  })
  await router.push(path)
  let search!: ReturnType<typeof useSearchState>
  mount(
    defineComponent({
      setup() {
        search = useSearchState()
        return () => h('div')
      },
    }),
    {
      global: {
        plugins: [
          router,
          createI18nPlugin(createLocale({ languages: ['de'], document: null })),
        ],
      },
    },
  )
  return { search, router }
}

describe('useSearchState', () => {
  it('turns the URL into a request in the language of the page', async () => {
    const { search } = await setup('/datasets?q=parking&category=mobility')
    expect(search.request.value).toMatchObject({
      q: 'parking',
      category: ['mobility'],
      sort: 'relevance',
      lang: 'de',
    })
  })

  it('writes a change into the URL and keeps the rest', async () => {
    const { search, router } = await setup('/datasets?q=bike')
    await search.toggle('nature', 'realtime')
    await search.setSort('modified')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({
      q: 'bike',
      nature: ['realtime'],
      sort: 'modified',
    })
    await search.toggle('nature', 'realtime')
    expect(router.currentRoute.value.query.nature).toBeUndefined()
  })

  it('keeps the page in the URL and starts again at the first when the search changes', async () => {
    const { search, router } = await setup('/datasets?q=bike&page=3')
    expect(search.state.value.page).toBe(3)
    await search.setPage(4)
    expect(router.currentRoute.value.query).toEqual({ q: 'bike', page: '4' })
    await search.toggle('nature', 'realtime')
    expect(router.currentRoute.value.query.page).toBeUndefined()
  })

  it('adds a history entry for a page, so back returns to the page before, and replaces it for a correction', async () => {
    const { search, router } = await setup('/datasets?q=bike')
    await search.setPage(2)
    await search.setPage(3)
    router.back()
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ q: 'bike', page: '2' })
    router.forward()
    await flushPromises()
    expect(router.currentRoute.value.query.page).toBe('3')
    await search.correctPage(2)
    router.back()
    await flushPromises()
    expect(router.currentRoute.value.query.page).toBe('2')
  })

  it('sets and clears a flag and the coverage, and resets everything', async () => {
    const { search, router } = await setup('/datasets?q=bike')
    await search.setClosed(true)
    await search.setGeospatial(false)
    await search.setCoverage('2020', '2022')
    expect(router.currentRoute.value.query).toMatchObject({
      closed: 'true',
      geospatial: 'false',
      from: '2020',
      to: '2022',
    })
    expect(search.activeCount.value).toBe(3)
    await search.clearFilters()
    expect(router.currentRoute.value.query).toEqual({ q: 'bike' })
    await search.reset()
    expect(router.currentRoute.value.query).toEqual({})
  })
})
