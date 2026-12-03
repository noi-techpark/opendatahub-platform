import { afterEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { edda, harness } from '../../test/support.ts'
import SignInGate from './SignInGate.vue'

afterEach(() => {
  sessionStorage.clear()
  localStorage.clear()
})

const page = { default: () => h('p', 'the page') }

describe('SignInGate', () => {
  it('shows the sign-in prompt instead of a page that needs a session, and leaves for Keycloak only on its button', async () => {
    const context = harness()
    const wrapper = context.mountShell(SignInGate, { required: true }, page)
    expect(wrapper.text()).not.toContain('the page')
    expect(wrapper.get('h1').text()).toBe('Sign in to continue')
    expect(context.navigated).toEqual([])
    await wrapper.get('button').trigger('click')
    await vi.waitFor(() => expect(context.navigated).toHaveLength(1))
  })

  it('shows a page that needs none', () => {
    const wrapper = harness().mountShell(SignInGate, { required: false }, page)
    expect(wrapper.text()).toBe('the page')
  })

  it('shows the page while a hint says a session is alive and Keycloak has not answered, then the prompt if none is', async () => {
    const context = harness({ hint: 'bm9uY2Utb2YtdGhpcy1zaWduLWlu' })
    const wrapper = context.mountShell(SignInGate, { required: true }, page)
    expect(wrapper.text()).toBe('the page')
    context.session.signOut()
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).not.toContain('the page')
    expect(wrapper.get('h1').text()).toBe('Sign in to continue')
  })

  it('shows the page to a person who is signed in', async () => {
    const context = harness()
    await context.signInAs(edda)
    const wrapper = context.mountShell(SignInGate, { required: true }, page)
    expect(wrapper.text()).toBe('the page')
  })
})
