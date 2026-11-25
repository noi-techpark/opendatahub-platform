import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { RouterView } from 'vue-router'
import { appPlugins, fakeCatalog, ok, summary } from '../../test/support.ts'

async function open(total: number, path = '/datasets') {
  const client = fakeCatalog({
    '/v1/datasets': () =>
      ok({
        items: Array.from({ length: Math.min(total, 20) }, (_, index) => ({
          ...summary,
          id: `d${index}`,
        })),
        facets: {},
        total,
      }),
  })
  const { plugins, router } = appPlugins(client)
  await router.push(path)
  const wrapper = mount(RouterView, {
    global: { plugins },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

const navs = (wrapper: ReturnType<typeof mount>) =>
  wrapper
    .findAll('nav')
    .filter((nav) =>
      nav.attributes('aria-label')?.startsWith('Pages of results'),
    )

describe('SearchView pagination', () => {
  it('shows the pages above the results and below them, named apart', async () => {
    const wrapper = await open(45)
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
    const wrapper = await open(45)
    const [top, bottom] = navs(wrapper)
    expect(top!.text()).not.toContain('Showing')
    expect(bottom!.text()).toContain('Showing 1–20 of 45')
  })

  it('has neither pagination when everything fits on one page', async () => {
    const wrapper = await open(12)
    expect(navs(wrapper)).toHaveLength(0)
  })
})
