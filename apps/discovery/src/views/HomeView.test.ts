import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { appPlugins, fakeCatalog, ok } from '../../test/support.ts'
import HomeView from './HomeView.vue'

async function home() {
  const client = fakeCatalog({
    '/v1/datasets': () => ok({ items: [], facets: {}, total: 37 }),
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
