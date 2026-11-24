import { afterEach, describe, expect, it, vi } from 'vitest'
import { catalogTool, edda, harness, iamUrl } from '../../test/support.ts'
import UserControls from './UserControls.vue'

afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

function controls(context: ReturnType<typeof harness>) {
  return context.mountShell(UserControls, {
    placement: 'menu',
    config: { iamUrl },
    navigate: vi.fn(),
  })
}

describe('the user controls in the small-screen menu', () => {
  it('offer sign-in to an anonymous visitor', () => {
    const wrapper = controls(harness())
    expect(wrapper.get('button').text()).toBe('Sign in')
  })

  it('list the tools as links, then the account and sign-out', async () => {
    const context = harness()
    const signOut = vi.spyOn(context.session, 'signOut')
    const wrapper = controls(context)
    await context.signInAs(edda)
    await vi.waitFor(() =>
      expect(wrapper.get('[data-testid="user-name"]').text()).toBe(
        'Signed in as Edda Editor',
      ),
    )
    const links = wrapper
      .findAll('a')
      .map((link) => [link.text(), link.attributes('href')])
    expect(links).toEqual([
      [catalogTool.label, catalogTool.url],
      ['Account', iamUrl],
    ])
    expect(wrapper.get('nav').attributes('aria-label')).toBe('User menu')

    await wrapper.get('button').trigger('click')
    expect(signOut).toHaveBeenCalledOnce()
  })
})
