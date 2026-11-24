import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from './App.vue'
import { appPlugins } from '../test/support.ts'

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

const config = {
  environment: 'prod',
  badge: null,
  robots: 'index',
  catalogApiUrl: 'https://catalog.example',
  iamUrl: 'https://account.example',
  keycloak: {
    url: 'https://auth.example/auth',
    realm: 'noi',
    clientId: 'opendatahub-console',
    issuer: 'https://auth.example/auth/realms/noi',
  },
  appUrls: {
    discovery: 'https://discovery.example',
    console: 'https://console.example',
    backoffice: 'https://backoffice.example',
  },
} as const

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
