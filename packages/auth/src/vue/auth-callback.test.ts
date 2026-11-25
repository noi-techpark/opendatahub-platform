import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { harness, jwt, tokenResponse } from '../../test/support.ts'
import { useAuthCallback } from './auth-callback.ts'
import { sessionPlugin } from './plugin.ts'

afterEach(() => {
  sessionStorage.clear()
  window.history.replaceState(null, '', '/')
  window.name = ''
  vi.restoreAllMocks()
})

function arrive(query: string) {
  window.history.replaceState(null, '', `/auth/callback${query}`)
}

function mountCallback(context: ReturnType<typeof harness>) {
  let callback!: ReturnType<typeof useAuthCallback>
  const wrapper = mount(
    defineComponent({
      setup() {
        callback = useAuthCallback()
        return () => h('p', callback.outcome.value.status)
      },
    }),
    { global: { plugins: [sessionPlugin(context.session)] } },
  )
  return { wrapper, callback }
}

async function mountCallbackAndSettle(context: ReturnType<typeof harness>) {
  const mounted = mountCallback(context)
  await flushPromises()
  return mounted
}

async function stateOf(context: ReturnType<typeof harness>, next: string) {
  await context.session.signIn(next)
  return new URL(context.navigate.mock.calls.at(-1)![0]).searchParams.get(
    'state',
  )
}

describe('useAuthCallback', () => {
  it('completes the sign-in and says where to go next', async () => {
    const context = harness()
    const state = await stateOf(context, '/datasets')
    context.network.mockResolvedValueOnce(tokenResponse(jwt()))
    arrive(`?code=c&state=${state}`)
    const { callback } = mountCallback(context)
    await flushPromises()
    expect(callback.outcome.value).toEqual({
      status: 'signed-in',
      next: '/datasets',
    })
    expect(context.session.signedIn.get()).toBe(true)
  })

  it('reports a silent sign-in that found no Keycloak session', async () => {
    await harness().signInWith(tokenResponse(jwt()))
    const context = harness()
    context.network.mockResolvedValue(new Response(null))
    await context.session.restore('/back')
    const state = new URL(context.navigate.mock.calls[0]![0]).searchParams.get(
      'state',
    )
    arrive(`?state=${state}&error=login_required`)
    const { callback } = mountCallback(context)
    await flushPromises()
    expect(callback.outcome.value).toEqual({
      status: 'sign-in-required',
      next: '/back',
    })
  })

  it('runs again when the page comes back from the back-forward cache, and only then', async () => {
    await harness().signInWith(tokenResponse(jwt()))
    const context = harness()
    context.network.mockResolvedValue(new Response(null))
    await context.session.restore('/back')
    const state = new URL(context.navigate.mock.calls[0]![0]).searchParams.get(
      'state',
    )
    arrive(`?state=${state}&error=login_required`)
    const { wrapper, callback } = mountCallback(context)
    await flushPromises()
    expect(callback.outcome.value.status).toBe('sign-in-required')

    const pageshow = (persisted: boolean) =>
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }))

    pageshow(false)
    await flushPromises()
    expect(callback.outcome.value.status).toBe('sign-in-required')

    pageshow(true)
    await flushPromises()
    expect(callback.outcome.value).toEqual({ status: 'left', next: '/back' })

    wrapper.unmount()
    const before = context.network.mock.calls.length
    pageshow(true)
    await flushPromises()
    expect(context.network.mock.calls.length).toBe(before)
  })

  it('reports why a sign-in failed and starts another on request', async () => {
    const context = harness()
    const state = await stateOf(context, '/datasets?q=bus')
    arrive(`?state=${state}&error=access_denied&error_description=Denied`)
    const { callback } = mountCallback(context)
    await flushPromises()
    expect(callback.outcome.value).toEqual({
      status: 'failed',
      failure: { code: 'refused', detail: 'Denied', next: '/datasets?q=bus' },
    })
    await callback.retry()
    expect(context.navigate).toHaveBeenCalledTimes(2)
    const flow = JSON.parse(sessionStorage.getItem('opendatahub-oidc-flow')!)
    expect(flow.next).toBe('/datasets?q=bus')
  })

  it('leaves quietly for where the sign-in was going when Back returns to an answer already used', async () => {
    const context = harness()
    const state = await stateOf(context, '/profile')
    arrive(`?state=${state}&error=login_required`)
    await mountCallbackAndSettle(context)
    await context.session.signIn('/profile')
    const again = mountCallback(context)
    await flushPromises()
    expect(again.callback.outcome.value).toEqual({
      status: 'left',
      next: '/profile',
    })
    expect(context.session.signedIn.get()).toBe(false)
  })

  it('leaves quietly for the start page when the page has no answer and no request behind it', async () => {
    const context = harness()
    arrive('')
    const { callback } = mountCallback(context)
    await flushPromises()
    expect(callback.outcome.value).toEqual({ status: 'left', next: '/' })
  })

  it("still fails for an error or a code that is not this tab's, even with a request pending", async () => {
    const context = harness()
    await stateOf(context, '/profile')
    for (const query of [
      '?error=access_denied&state=forged',
      '?code=c&state=forged',
      '?error=server_error',
    ]) {
      arrive(query)
      const { callback } = mountCallback(context)
      await flushPromises()
      expect(callback.outcome.value.status).toBe('failed')
    }
  })

  it('retries to the start page when the answer belongs to no request of this tab', async () => {
    const context = harness()
    arrive('?code=c&state=forged')
    const { callback } = mountCallback(context)
    await flushPromises()
    expect(callback.outcome.value).toEqual({
      status: 'failed',
      failure: { code: 'answer-mismatch' },
    })
    await callback.retry()
    const flow = JSON.parse(sessionStorage.getItem('opendatahub-oidc-flow')!)
    expect(flow.next).toBe('/')
  })

  it('passes the answer to the page that opened the sign-in window', async () => {
    const context = harness()
    const post = vi.fn()
    vi.spyOn(window, 'close').mockImplementation(() => {})
    Object.defineProperty(window, 'opener', {
      value: { postMessage: post },
      configurable: true,
    })
    window.name = 'opendatahub-oidc-popup'
    arrive('?code=c&state=s')
    const { callback } = mountCallback(context)
    await flushPromises()
    expect(post).toHaveBeenCalledOnce()
    expect(callback.outcome.value).toEqual({ status: 'handed-over' })
    Object.defineProperty(window, 'opener', { value: null, configurable: true })
  })
})
