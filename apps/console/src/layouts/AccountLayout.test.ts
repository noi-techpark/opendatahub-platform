import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { appPlugins } from '../../test/support.ts'
import AccountLayout from './AccountLayout.vue'

async function layout(path: string) {
  const Page = defineComponent({ template: '<p>page</p>' })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/',
        component: AccountLayout,
        children: [
          { path: '', component: Page },
          { path: 'settings', component: Page },
          { path: 'tokens', component: Page },
          { path: 'tokens/new', component: Page },
        ],
      },
    ],
  })
  await router.push(path)
  return mount(RouterView, {
    global: { plugins: [...appPlugins({ signedIn: true }), router] },
  })
}

function current(wrapper: Awaited<ReturnType<typeof layout>>): string[] {
  return wrapper
    .findAll('nav a[aria-current="page"]')
    .map((link) => link.text())
}

describe('AccountLayout', () => {
  it('names the navigation and marks the page the person is on', async () => {
    const wrapper = await layout('/settings')
    expect(wrapper.get('nav').attributes('aria-label')).toBe('Your account')
    expect(wrapper.findAll('nav a').map((link) => link.text())).toEqual([
      'Overview',
      'Settings',
      'API tokens',
    ])
    expect(current(wrapper)).toEqual(['Settings'])
  })

  it('marks the overview only on the overview', async () => {
    expect(current(await layout('/'))).toEqual(['Overview'])
  })

  it('keeps the tokens marked on the new token form', async () => {
    expect(current(await layout('/tokens/new'))).toEqual(['API tokens'])
  })
})
