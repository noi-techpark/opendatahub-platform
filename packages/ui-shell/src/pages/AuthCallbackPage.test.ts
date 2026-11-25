import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { harness } from '../../test/support.ts'
import AuthCallbackPage from './AuthCallbackPage.vue'

afterEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  window.history.replaceState(null, '', '/')
})

async function arrive(context: ReturnType<typeof harness>, query: string) {
  await context.session.signIn('/datasets')
  const { state } = JSON.parse(sessionStorage.getItem('opendatahub-oidc-flow')!)
  window.history.replaceState(
    null,
    '',
    `/auth/callback?${query.replace('STATE', state)}`,
  )
}

describe('AuthCallbackPage and a language kept for the person who left', () => {
  function stale() {
    localStorage.setItem('opendatahub.locale.account', 'de')
    localStorage.setItem('opendatahub.locale.subject', 'user-edda')
  }

  it('drops it when the callback fails, since nobody came back', async () => {
    stale()
    const context = harness()
    expect(context.controller.get()).toBe('de')
    await arrive(context, 'error=access_denied&state=STATE')
    context.mountShell(AuthCallbackPage)
    await flushPromises()
    expect(context.controller.get()).toBe('en')
    expect(localStorage.getItem('opendatahub.locale.account')).toBeNull()
  })

  it('keeps it when the same person comes back', async () => {
    stale()
    const context = harness()
    await arrive(context, 'code=c&state=STATE')
    context.mountShell(AuthCallbackPage)
    context.controller.signIn('user-edda')
    await flushPromises()
    expect(context.controller.get()).toBe('de')
    expect(localStorage.getItem('opendatahub.locale.account')).toBe('de')
  })
})

describe('AuthCallbackPage', () => {
  it('tells the app where to go once the session is open', async () => {
    const context = harness()
    await arrive(context, 'code=c&state=STATE')
    const wrapper = context.mountShell(AuthCallbackPage)
    expect(wrapper.text()).toBe('Signing you in…')
    await flushPromises()
    expect(wrapper.emitted('signedIn')).toEqual([['/datasets']])
  })

  it('hands the person to the sign-in page when Keycloak holds no session', async () => {
    const context = harness()
    await context.session.resume('/datasets').catch(() => {})
    const { state } = JSON.parse(
      sessionStorage.getItem('opendatahub-oidc-flow')!,
    )
    window.history.replaceState(
      null,
      '',
      `/auth/callback?error=login_required&state=${state}`,
    )
    const wrapper = context.mountShell(AuthCallbackPage)
    await flushPromises()
    expect(wrapper.emitted('signInRequired')).toEqual([['/datasets']])
    expect(wrapper.text()).toBe('Taking you to the sign-in page…')
  })

  it('says why the sign-in failed and offers to try again', async () => {
    const context = harness()
    await arrive(context, 'error=access_denied&state=STATE')
    const wrapper = context.mountShell(AuthCallbackPage)
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Sign-in failed')
    expect(wrapper.text()).toContain('The sign-in was refused: access_denied')
    expect(wrapper.get('button').text()).toBe('Try again')
  })

  it('starts the retry towards the page the person was going to', async () => {
    const context = harness()
    await arrive(context, 'error=access_denied&state=STATE')
    const wrapper = context.mountShell(AuthCallbackPage)
    await flushPromises()
    sessionStorage.clear()
    await wrapper.get('button').trigger('click')
    await flushPromises()
    const flow = JSON.parse(sessionStorage.getItem('opendatahub-oidc-flow')!)
    expect(flow.next).toBe('/datasets')
  })

  it('refuses an answer that belongs to no request of this tab', async () => {
    const context = harness()
    window.history.replaceState(null, '', '/auth/callback?code=c&state=forged')
    const wrapper = context.mountShell(AuthCallbackPage)
    await flushPromises()
    expect(wrapper.text()).toContain(
      'does not belong to a request from this page',
    )
    expect(wrapper.emitted('signedIn')).toBeUndefined()
  })
})

describe('AuthCallbackPage and the Back button from the login', () => {
  it('hands the page over to where the sign-in was going, without showing a failure', async () => {
    const context = harness()
    await context.session.signIn('/profile')
    const { state } = JSON.parse(
      sessionStorage.getItem('opendatahub-oidc-flow')!,
    )
    window.history.replaceState(
      null,
      '',
      `/auth/callback?error=login_required&state=${state}`,
    )
    context.mountShell(AuthCallbackPage)
    await flushPromises()
    await context.session.signIn('/profile')

    const wrapper = context.mountShell(AuthCallbackPage)
    await flushPromises()
    expect(wrapper.emitted('left')).toEqual([['/profile']])
    expect(wrapper.find('[role="alert"], button').exists()).toBe(false)
  })
})
