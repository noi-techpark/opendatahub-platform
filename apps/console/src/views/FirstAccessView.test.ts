import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { appPlugins, config } from '../../test/support.ts'
import FirstAccessView from './FirstAccessView.vue'

afterEach(() => {
  document.body.innerHTML = ''
})

async function view() {
  const Empty = defineComponent({ template: '<p />' })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: Empty },
      { path: '/first-access', component: FirstAccessView },
    ],
  })
  await router.push('/first-access')
  const wrapper = mount(FirstAccessView, {
    attachTo: document.body,
    global: { plugins: [...appPlugins({ signedIn: true }), router] },
  })
  await flushPromises()
  return { wrapper, router }
}

describe('FirstAccessView', () => {
  it('welcomes the person in a dialog with what they can do now', async () => {
    await view()
    const dialog = document.body.querySelector('[role="dialog"]')!
    expect(dialog.textContent).toContain('Welcome to Open Data Hub')
    const hrefs = [...dialog.querySelectorAll('a')].map((link) =>
      link.getAttribute('href'),
    )
    expect(hrefs).toContain(config.appUrls.discovery)
    expect(hrefs).toContain('/credentials')
    expect(hrefs).toContain('/profile')
  })

  it('offers Start exploring at discovery', async () => {
    await view()
    const start = [...document.body.querySelectorAll('a')].find(
      (link) => link.textContent?.trim() === 'Start exploring',
    )!
    expect(start.getAttribute('href')).toBe(config.appUrls.discovery)
  })

  it('lands on the overview when the dialog is closed', async () => {
    const { router } = await view()
    const close = document.body.querySelector<HTMLButtonElement>(
      '[role="dialog"] button[aria-label="Close"]',
    )!
    close.click()
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/')
  })
})
