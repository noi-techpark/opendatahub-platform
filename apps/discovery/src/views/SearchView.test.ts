import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { RouterView } from 'vue-router'
import { appPlugins, fakeCatalog, ok, summary } from '../../test/support.ts'

type Query = { params: { query: Record<string, unknown> } }

const pageSize = 20

function collections(
  totalOf: number | ((query: Query['params']['query']) => number),
  asked: Query['params']['query'][] = [],
) {
  return (init: unknown) => {
    const query = (init as Query).params.query
    const total = typeof totalOf === 'number' ? totalOf : totalOf(query)
    // The overview behind "N of M collections" asks for one collection; it is not a search.
    if (query.pagesize !== 1) asked.push(query)
    const pagenumber = Number(query.pagenumber ?? 1)
    const start = (pagenumber - 1) * pageSize
    return ok({
      items: Array.from(
        { length: Math.max(0, Math.min(pageSize, total - start)) },
        (_, index) => ({ ...summary, id: `d${start + index}` }),
      ),
      total,
      totalPages: Math.ceil(total / pageSize),
      pagenumber,
      pagesize: pageSize,
    })
  }
}

async function open(
  total: number | ((query: Query['params']['query']) => number),
  path = '/',
  asked: Query['params']['query'][] = [],
  facets: Query['params']['query'][] = [],
) {
  const client = fakeCatalog({
    '/v1/collections': collections(total, asked),
    '/v1/collections/facets': (init) => {
      const query = (init as Partial<Query>).params?.query
      if (query) facets.push(query)
      return ok({})
    },
  })
  const { plugins, router } = appPlugins(client)
  await router.push(path)
  const wrapper = mount(RouterView, {
    global: { plugins },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, router }
}

const navs = (wrapper: ReturnType<typeof mount>) =>
  wrapper
    .findAll('nav')
    .filter((nav) =>
      nav.attributes('aria-label')?.startsWith('Pages of results'),
    )

describe('SearchView pagination', () => {
  it('shows the pages above the results and below them, named apart', async () => {
    const { wrapper } = await open(45)
    const found = navs(wrapper)
    expect(found.map((nav) => nav.attributes('aria-label'))).toEqual([
      'Pages of results, top',
      'Pages of results',
    ])
    const list = wrapper.get('ul.grid').element
    const [top, bottom] = found.map((nav) => nav.element)
    expect(
      top!.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      list.compareDocumentPosition(bottom!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('writes the range once, at the bottom', async () => {
    const { wrapper } = await open(45)
    const [top, bottom] = navs(wrapper)
    expect(top!.text()).not.toContain('Showing')
    expect(bottom!.text()).toContain('Showing 1–20 of 45')
  })

  it('has neither pagination when everything fits on one page', async () => {
    const { wrapper } = await open(12)
    expect(navs(wrapper)).toHaveLength(0)
  })
})

describe('SearchView at the root', () => {
  it('is the page of the root path and ends with the site footer', async () => {
    const { wrapper, router } = await open(3)
    expect(router.currentRoute.value.path).toBe('/')
    expect(wrapper.find('input').exists()).toBe(true)
    const footer = wrapper.get('footer')
    expect(footer.findAll('a').map((a) => a.attributes('href'))).toContain(
      'https://docs.example',
    )
  })
})

describe('SearchView paging through the API', () => {
  it('states the total and the page count above the results', async () => {
    const { wrapper } = await open(45, '/?page=2')
    expect(wrapper.get('p[aria-live]').text()).toBe(
      '45 of 45 collections · Page 2 of 3',
    )
  })

  it('asks for the page of the URL and for the facets at the same time, without paging or order', async () => {
    const asked: Query['params']['query'][] = []
    const facets: Query['params']['query'][] = []
    const { wrapper } = await open(45, '/?q=park&page=3', asked, facets)
    expect(asked).toEqual([
      { q: 'park', sort: 'relevance', lang: 'en', pagenumber: 3, pagesize: 20 },
    ])
    expect(facets).toEqual([{ q: 'park' }])
    expect(wrapper.text()).toContain('Showing 41–45 of 45')
  })

  it('puts the page in the URL, so back returns to the page before', async () => {
    const { wrapper, router } = await open(45)
    await wrapper.get('button[aria-label="Page 2"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query.page).toBe('2')
    await wrapper.get('button[aria-label="Page 3"]').trigger('click')
    await flushPromises()
    router.back()
    await flushPromises()
    expect(router.currentRoute.value.query.page).toBe('2')
    expect(wrapper.text()).toContain('Showing 21–40 of 45')
  })

  it('lands on the last page for a link beyond it', async () => {
    const { wrapper, router } = await open(45, '/?page=9')
    await flushPromises()
    expect(router.currentRoute.value.query.page).toBe('3')
    expect(wrapper.text()).toContain('Showing 41–45 of 45')
  })

  it('keeps the page of a link to a larger search that replaces a one-page search', async () => {
    const { wrapper, router } = await open((query) =>
      query.q === 'big' ? 45 : 5,
    )
    expect(navs(wrapper)).toHaveLength(0)
    await router.push('/?q=big&page=2')
    await flushPromises()
    await flushPromises()
    expect(router.currentRoute.value.query.page).toBe('2')
    expect(wrapper.text()).toContain('Showing 21–40 of 45')
  })

  it('sends a drawn area as WKT in the query of the list and of the facets', async () => {
    const shape = 'POLYGON ((11 46, 12 46, 12 47, 11 46))'
    const asked: Query['params']['query'][] = []
    const facets: Query['params']['query'][] = []
    await open(3, `/?shape=${encodeURIComponent(shape)}`, asked, facets)
    expect(asked[0]?.shape).toBe(shape)
    expect(facets[0]?.shape).toBe(shape)
  })
})

describe('SearchView URL state', () => {
  it('pushes a submitted search and a facet, so back undoes them', async () => {
    const { wrapper, router } = await open(12)
    await wrapper
      .get('input[type="search"], input[type="text"]')
      .setValue('bike')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ q: 'bike' })
    await wrapper
      .findAll('label')
      .find((label) => label.text().startsWith('Mobility'))!
      .get('input')
      .setValue(true)
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({
      q: 'bike',
      category: 'mobility',
    })
    router.back()
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ q: 'bike' })
    router.back()
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({})
    expect(
      (
        wrapper.get('input[type="search"], input[type="text"]')
          .element as HTMLInputElement
      ).value,
    ).toBe('')
  })

  it('renders from the URL: the box, the chips and the page', async () => {
    const { wrapper } = await open(45, '/?q=park&category=tourism&page=2')
    expect(
      (
        wrapper.get('input[type="search"], input[type="text"]')
          .element as HTMLInputElement
      ).value,
    ).toBe('park')
    expect(wrapper.text()).toContain('Tourism')
    expect(wrapper.text()).toContain('Page 2 of 3')
  })

  it('says a view is too detailed to share as a link instead of writing it', async () => {
    const licenses = Array.from(
      { length: 90 },
      (_, index) =>
        `license=${String(index).padStart(3, '0')}${'x'.repeat(96)}`,
    )
    const { wrapper, router } = await open(12, `/?${licenses.join('&')}`)
    expect(wrapper.text()).not.toContain('too detailed to share')
    const before = router.currentRoute.value.fullPath
    await wrapper
      .findAll('label')
      .find((label) => label.text().startsWith('Mobility'))!
      .get('input')
      .setValue(true)
    await flushPromises()
    expect(wrapper.text()).toContain('too detailed to share as a link')
    expect(router.currentRoute.value.fullPath).toBe(before)
  })
})

describe('SearchView clear button', () => {
  const clear = (wrapper: ReturnType<typeof mount>) =>
    wrapper.find('button[aria-label="Clear the search"]')

  it('is there only while the box holds text', async () => {
    const empty = await open(12, '/')
    expect(clear(empty.wrapper).exists()).toBe(false)
    const typed = await open(12, '/?q=bike')
    expect(clear(typed.wrapper).exists()).toBe(true)
  })

  it('empties the box, removes q from the URL and keeps the focus in the box', async () => {
    const { wrapper, router } = await open(12, '/?q=bike&category=mobility')
    await clear(wrapper).trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ category: 'mobility' })
    const input = wrapper.get('input[type="text"]')
    expect((input.element as HTMLInputElement).value).toBe('')
    expect(document.activeElement).toBe(input.element)
    expect(clear(wrapper).exists()).toBe(false)
  })

  it('does the same on Escape', async () => {
    const { wrapper, router } = await open(12, '/?q=bike')
    await wrapper
      .get('input[type="text"]')
      .trigger('keydown', { key: 'Escape' })
    await flushPromises()
    expect(router.currentRoute.value.query.q).toBeUndefined()
  })

  it('searches for the access levels of the link and counts them as filters', async () => {
    const asked: Query['params']['query'][] = []
    await open(12, '/?access=partly&access=closed', asked)
    expect(asked.at(-1)?.access).toEqual(['partly', 'closed'])
  })
})
