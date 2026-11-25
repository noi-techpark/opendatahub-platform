import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { appPlugins, fakeCatalog, ok } from '../../test/support.ts'
import HomeView from './HomeView.vue'

async function home() {
  const client = fakeCatalog({
    '/v1/datasets': () =>
      ok({ items: [], total: 37, totalPages: 37, pagenumber: 1, pagesize: 1 }),
    '/v1/datasets/facets': () =>
      ok({ category: [{ value: 'mobility', count: 6 }] }),
  })
  const { plugins, router } = appPlugins(client)
  await router.push('/')
  const wrapper = mount(HomeView, { global: { plugins } })
  await flushPromises()
  return { wrapper, router }
}

describe('HomeView', () => {
  it('states the dataset total from the catalog', async () => {
    const { wrapper } = await home()
    expect(wrapper.text()).toContain('37 datasets on mobility')
  })

  it('offers each domain as a link to the search of its category, with how many datasets it holds', async () => {
    const { wrapper } = await home()
    const links = wrapper.findAll('h3 a')
    expect(links.map((a) => a.text())).toEqual([
      'Mobility',
      'Tourism',
      'Environment',
      'Agriculture',
      'Municipality',
    ])
    expect(links[0]?.attributes('href')).toBe('/datasets?category=mobility')
    expect(wrapper.text()).toContain('6 datasets')
    expect(wrapper.text()).toContain('0 datasets')
  })

  it('ends with a footer of real links only', async () => {
    const { wrapper } = await home()
    const footer = wrapper.get('footer')
    const links = footer.findAll('a').map((a) => a.attributes('href'))
    expect(links).toContain('/datasets')
    expect(links).toContain('https://docs.example')
    expect(links).toContain('https://console.example')
    expect(links).toContain('mailto:help@example.org')
    expect(links.every((href) => href && href !== '#')).toBe(true)
    expect(footer.text()).not.toMatch(/Privacy|Terms/)
  })

  it('sends the trimmed text of the search box to the datasets page', async () => {
    const { wrapper, router } = await home()
    const push = vi.spyOn(router, 'push').mockResolvedValue(undefined)
    await wrapper.get('input').setValue(' bike sharing ')
    await wrapper.get('form').trigger('submit')
    expect(push).toHaveBeenCalledExactlyOnceWith({
      path: '/datasets',
      query: { q: 'bike sharing' },
    })
  })

  it('links the topics to searches', async () => {
    const { wrapper } = await home()
    const link = wrapper.findAll('a').find((a) => a.text() === 'Air quality')
    expect(link?.attributes('href')).toBe('/datasets?q=air+quality')
  })
})
