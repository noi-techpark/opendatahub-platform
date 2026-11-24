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
})
