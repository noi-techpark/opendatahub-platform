import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from './App.vue'
import { appPlugins, config } from '../test/support.ts'

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('App', () => {
  it('shows the error page for a failing route and the next route once the person navigates', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const Broken = defineComponent({
      setup: () => () => {
        throw new Error('boom')
      },
    })
    const Fine = defineComponent({ setup: () => () => h('p', 'fine') })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: Fine },
        { path: '/broken', component: Broken },
        { path: '/fine', component: Fine },
      ],
    })
    await router.push('/broken')
    const wrapper = mount(App, {
      props: { config },
      global: {
        plugins: [...appPlugins({ signedIn: false, tools: [] }), router],
      },
    })
    await flushPromises()
    expect(wrapper.text()).toContain('Something went wrong')

    await router.push('/fine')
    await flushPromises()
    expect(wrapper.get('main').text()).toBe('fine')
  })

  it('has the documentation and the request at the bottom of the sidebar, without a bare help address, and the request in the header', async () => {
    vi.stubGlobal(
      'matchMedia',
      (query: string) =>
        ({
          matches: true,
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    )
    const Fine = defineComponent({ setup: () => () => h('p', 'fine') })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: Fine }],
    })
    await router.push('/')
    const wrapper = mount(App, {
      props: { config },
      global: { plugins: [...appPlugins({ signedIn: true }), router] },
    })
    await flushPromises()
    const footer = wrapper.get('aside nav').findAll('a')
    const links = footer
      .slice(-2)
      .map((link) => [link.text(), link.attributes('href')])
    expect(links).toEqual([
      ['Documentation', config.docsUrl],
      [
        'Send a request',
        `mailto:${config.helpEmail}?subject=Open%20Data%20Hub%20request`,
      ],
    ])
    expect(
      footer.some(
        (link) => link.attributes('href') === `mailto:${config.helpEmail}`,
      ),
    ).toBe(false)
    expect(wrapper.get('header a[href^="mailto:"]').attributes('href')).toBe(
      `mailto:${config.helpEmail}?subject=Open%20Data%20Hub%20request`,
    )
    expect(
      wrapper
        .findAll('header a')
        .some((a) => a.attributes('href') === config.docsUrl),
    ).toBe(true)
    vi.unstubAllGlobals()
  })
})
