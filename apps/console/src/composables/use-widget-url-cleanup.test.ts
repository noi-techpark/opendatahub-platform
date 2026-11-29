import { urlQuery } from 'opendatahub-vue-design/url-state'
import { useUrlState } from 'opendatahub-vue-design/url-state/vue'
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { mapWidgetUrl } from '../views/overview.url.ts'
import {
  hasWidgetParams,
  useWidgetUrlCleanup,
} from './use-widget-url-cleanup.ts'

describe('hasWidgetParams', () => {
  it('looks for the prefix of the id and nothing else', () => {
    expect(hasWidgetParams({ 'a.map': '1' }, 'a')).toBe(true)
    expect(hasWidgetParams({ ab: '1', 'b.map': '2' }, 'a')).toBe(false)
  })
})

describe('useWidgetUrlCleanup', () => {
  async function page(location: string, first: string[]) {
    const router = createRouter({
      history: createMemoryHistory(),
      ...urlQuery,
      routes: [{ path: '/', component: { render: () => null } }],
    })
    await router.push(location)
    const ids = ref(first)
    mount(
      defineComponent({
        setup() {
          useWidgetUrlCleanup(() => ids.value, mapWidgetUrl)
          return () => h('div')
        },
      }),
      { global: { plugins: [router] } },
    )
    return { router, ids }
  }

  it('drops the parameters of a widget that leaves, and keeps the others and the fragment', async () => {
    const { router, ids } = await page(
      '/?a.map=11/46.5/11.35&b.map=12/46.4/11.3&a.sel=x:1&utm=1#top',
      ['a', 'b'],
    )
    ids.value = ['b']
    await vi.waitFor(() =>
      expect(router.currentRoute.value.query).toEqual({
        'b.map': '12/46.4/11.3',
        utm: '1',
      }),
    )
    expect(router.currentRoute.value.hash).toBe('#top')
  })

  it('leaves the parameters of a widget that was never on the page', async () => {
    const { router, ids } = await page('/?z.layers=a', ['a'])
    ids.value = []
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ 'z.layers': 'a' })
  })

  it('does not take a widget that arrives for one that leaves', async () => {
    const { router, ids } = await page('/?a.layers=a', [])
    ids.value = ['a']
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ 'a.layers': 'a' })
  })

  it('wins against a write of another widget made in the same tick', async () => {
    const { router, ids } = await page('/?a.layers=a&b.layers=b&utm=x', [
      'a',
      'b',
    ])
    const other = useUrlState(mapWidgetUrl('b'), { router })
    ids.value = ['b']
    other.set({ sel: { layer: 'b', id: '1' } })
    await vi.waitFor(() =>
      expect(router.currentRoute.value.query).toEqual({
        'b.layers': 'b',
        'b.sel': 'b:1',
        utm: 'x',
      }),
    )
  })

  it('cleans again when a write already on its way brings them back, and not once the widget is back', async () => {
    const { router, ids } = await page('/?a.layers=a&b.layers=b', ['a', 'b'])
    ids.value = ['b']
    await flushPromises()
    await router.push({ query: { 'a.layers': 'a', 'b.layers': 'c' } })
    await vi.waitFor(() =>
      expect(router.currentRoute.value.query).toEqual({ 'b.layers': 'c' }),
    )
    ids.value = ['a', 'b']
    await flushPromises()
    await router.push({ query: { 'a.layers': 'a', 'b.layers': 'c' } })
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({
      'a.layers': 'a',
      'b.layers': 'c',
    })
  })
})
