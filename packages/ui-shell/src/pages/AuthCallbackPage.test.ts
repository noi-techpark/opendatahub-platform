import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { connectLocale } from '../locale/connect.ts'
import { anna, edda, harness, languageCookie } from '../../test/support.ts'
import AuthCallbackPage from './AuthCallbackPage.vue'

afterEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  window.history.replaceState(null, '', '/')
})

async function arrive(context: ReturnType<typeof harness>, query: string) {
  await context.session.signIn('/collections')
  const { state } = JSON.parse(sessionStorage.getItem('opendatahub-oidc-flow')!)
  window.history.replaceState(
    null,
    '',
    `/auth/callback?${query.replace('STATE', state)}`,
  )
}

describe('AuthCallbackPage and a language kept for the person who left', () => {
  function connected(shared: ReturnType<typeof languageCookie>) {
    const context = harness({
      languageCookie: shared,
      hint: 'bm9uY2Utb2YtdGhpcy1zaWduLWlu',
    })
    connectLocale({
      session: context.session,
      identity: context.identity,
      controller: context.controller,
      iam: { putPreferences: vi.fn() },
    })
    return context
  }

  it('drops it when Keycloak refuses the callback, since nobody came back', async () => {
    const shared = languageCookie('de')
    const context = connected(shared)
    expect(context.controller.get()).toBe('de')
    await arrive(context, 'error=access_denied&state=STATE')
    context.mountShell(AuthCallbackPage)
    await flushPromises()
    expect(context.controller.get()).toBe('en')
    expect(shared.get()).toBeNull()
  })

  it('keeps it when the same person comes back', async () => {
    const shared = languageCookie('de')
    const context = connected(shared)
    context.answerFor({ ...edda, locale: 'de' })
    await arrive(context, 'code=c&state=STATE')
    context.mountShell(AuthCallbackPage)
    await flushPromises()
    expect(context.controller.get()).toBe('de')
    expect(shared.get()).toBe('de')
  })
})

describe('AuthCallbackPage', () => {
  it('goes where the sign-in was going once the session is open', async () => {
    const context = harness()
    const go = vi.spyOn(context.router, 'replace')
    await arrive(context, 'code=c&state=STATE')
    const wrapper = context.mountShell(AuthCallbackPage)
    expect(wrapper.text()).toBe('Signing you in…')
    await flushPromises()
    expect(go.mock.calls).toEqual([['/collections']])
  })

  it('goes nowhere when it is gone before IAM has answered', async () => {
    const context = harness()
    const go = vi.spyOn(context.router, 'replace')
    const answer = context.network.getMockImplementation()!
    let release!: () => void
    const held = new Promise<void>((resolve) => (release = resolve))
    context.network.mockImplementation(async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input))
      if (url.pathname === '/v1/me') await held
      return answer(input, init)
    })
    await arrive(context, 'code=c&state=STATE')
    const wrapper = context.mountShell(AuthCallbackPage)
    await vi.waitFor(() => expect(context.session.signedIn.get()).toBe(true))
    wrapper.unmount()
    release()
    await flushPromises()
    expect(go).not.toHaveBeenCalled()
  })

  it('waits for the language IAM holds before it goes on', async () => {
    const context = harness()
    const go = vi.spyOn(context.router, 'replace')
    context.answerFor(anna)
    await arrive(context, 'code=c&state=STATE')
    go.mockImplementation(async () => {
      expect(context.controller.get()).toBe('de')
    })
    context.mountShell(AuthCallbackPage)
    await flushPromises()
    expect(go).toHaveBeenCalledOnce()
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
    expect(flow.next).toBe('/collections')
  })

  it('refuses an answer to another request while this tab waits for its own', async () => {
    const context = harness()
    await context.session.signIn('/profile')
    window.history.replaceState(null, '', '/auth/callback?code=c&state=forged')
    const wrapper = context.mountShell(AuthCallbackPage)
    await flushPromises()
    expect(wrapper.text()).toContain(
      'does not belong to a request from this page',
    )
    expect(context.router.currentRoute.value.path).toBe('/')
  })
})

describe('AuthCallbackPage reached from a registration e-mail', () => {
  it('goes home without a failure when this tab started no sign-in', async () => {
    const context = harness()
    const go = vi.spyOn(context.router, 'replace')
    window.history.replaceState(
      null,
      '',
      '/auth/callback?code=c&state=elsewhere',
    )
    const wrapper = context.mountShell(AuthCallbackPage)
    await flushPromises()
    expect(go.mock.calls).toEqual([['/']])
    expect(wrapper.find('[role="alert"], button').exists()).toBe(false)
  })
})

describe('AuthCallbackPage and the Back button from the login', () => {
  it('hands the page over to where the sign-in was going, without showing a failure', async () => {
    const context = harness()
    const go = vi.spyOn(context.router, 'replace')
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
    expect(go.mock.calls).toEqual([['/profile']])
    expect(wrapper.find('[role="alert"], button').exists()).toBe(false)
  })
})
