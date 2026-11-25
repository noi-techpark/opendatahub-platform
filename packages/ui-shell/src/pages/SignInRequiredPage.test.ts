import { afterEach, describe, expect, it } from 'vitest'
import { harness } from '../../test/support.ts'
import SignInRequiredPage from './SignInRequiredPage.vue'

afterEach(() => {
  sessionStorage.clear()
  localStorage.clear()
})

describe('SignInRequiredPage', () => {
  it('asks the person to sign in and leaves for Keycloak only when they press the button', async () => {
    const context = harness()
    const wrapper = context.mountShell(SignInRequiredPage)
    expect(wrapper.get('h1').text()).toBe('Sign in to continue')
    expect(sessionStorage.getItem('opendatahub-oidc-flow')).toBeNull()

    await wrapper.get('button').trigger('click')
    await new Promise((resolve) => setTimeout(resolve))
    const flow = JSON.parse(sessionStorage.getItem('opendatahub-oidc-flow')!)
    expect(flow.silent).toBeUndefined()
  })

  it('is written in the visitor language', () => {
    const context = harness({ languages: ['it'] })
    const wrapper = context.mountShell(SignInRequiredPage)
    expect(wrapper.get('h1').text()).toBe('Accedi per continuare')
  })
})
