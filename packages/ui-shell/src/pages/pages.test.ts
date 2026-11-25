import { flushPromises, mount } from '@vue/test-utils'
import { createI18nPlugin } from '@opendatahub/i18n/vue'
import { createLocale } from '@opendatahub/i18n'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import ErrorBoundary from '../shell/ErrorBoundary.vue'
import ErrorPage from './ErrorPage.vue'
import NotFoundPage from './NotFoundPage.vue'

afterEach(() => localStorage.clear())

function plugins(language = 'en') {
  return [
    createI18nPlugin(createLocale({ languages: [language], document: null })),
  ]
}

describe('NotFoundPage', () => {
  it('brings no container of its own when framed, as the account frame pads the page', () => {
    const framed = mount(NotFoundPage, {
      props: { framed: true },
      global: { plugins: plugins() },
    })
    expect(framed.get('h1').text()).toBe('Page not found')
    expect(framed.html()).not.toMatch(/max-w-container|mx-auto/)
    const plain = mount(NotFoundPage, { global: { plugins: plugins() } })
    expect(plain.html()).toMatch(/max-w-container/)
  })

  it('has the page heading and a way back', () => {
    const wrapper = mount(NotFoundPage, { global: { plugins: plugins() } })
    expect(wrapper.get('h1').text()).toBe('Page not found')
    expect(wrapper.get('a').attributes('href')).toBe('/')
    expect(wrapper.get('a').text()).toBe('Go to the start page')
  })

  it('links to the given start page, in the visitor language', () => {
    const wrapper = mount(NotFoundPage, {
      props: { homeHref: '/start' },
      global: { plugins: plugins('de') },
    })
    expect(wrapper.get('h1').text()).toBe('Seite nicht gefunden')
    expect(wrapper.get('a').attributes('href')).toBe('/start')
  })
})

describe('ErrorPage', () => {
  it('announces the failure and offers to try again', async () => {
    const wrapper = mount(ErrorPage, { global: { plugins: plugins() } })
    expect(wrapper.get('[role="alert"] h1').text()).toBe('Something went wrong')
    await wrapper.get('button').trigger('click')
    expect(wrapper.emitted('retry')).toHaveLength(1)
  })
})

describe('ErrorBoundary', () => {
  afterEach(() => vi.restoreAllMocks())

  it('shows the error page instead of a broken child, and renders again on retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    let broken = true
    const Child = defineComponent({
      setup() {
        return () => {
          if (broken) throw new Error('boom')
          return h('p', 'content')
        }
      },
    })
    const wrapper = mount(ErrorBoundary, {
      slots: { default: () => h(Child) },
      global: { plugins: plugins() },
    })
    await flushPromises()
    expect(wrapper.text()).toContain('Something went wrong')
    expect(wrapper.text()).not.toContain('content')

    broken = false
    await wrapper.get('button').trigger('click')
    expect(wrapper.text()).toBe('content')
  })

  it('clears the failure when the reset key changes, for instance on navigation', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    let broken = true
    const Child = defineComponent({
      setup() {
        return () => {
          if (broken) throw new Error('boom')
          return h('p', 'content')
        }
      },
    })
    const wrapper = mount(ErrorBoundary, {
      props: { resetKey: '/a' },
      slots: { default: () => h(Child) },
      global: { plugins: plugins() },
    })
    await flushPromises()
    expect(wrapper.text()).toContain('Something went wrong')

    broken = false
    await wrapper.setProps({ resetKey: '/b' })
    expect(wrapper.text()).toBe('content')
  })
})
