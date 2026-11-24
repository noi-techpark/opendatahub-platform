import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { harness, jwt, tokenResponse } from '../../test/support.ts'
import { sessionPlugin } from './plugin.ts'
import { useSessionExpired } from './session-expired.ts'

afterEach(() => {
  sessionStorage.clear()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

async function expiredSession() {
  vi.useFakeTimers()
  const context = harness()
  await context.signInWith(tokenResponse(jwt(), { expires_in: 60 }))
  let prompt!: ReturnType<typeof useSessionExpired>
  const wrapper = mount(
    defineComponent({
      setup() {
        prompt = useSessionExpired()
        return () => h('p', prompt.open.value ? 'open' : 'closed')
      },
    }),
    { global: { plugins: [sessionPlugin(context.session)] } },
  )
  return { ...context, wrapper, prompt: () => prompt }
}

async function refuseRenewal(
  context: Awaited<ReturnType<typeof expiredSession>>,
) {
  context.network.mockResolvedValue(
    Response.json({ error: 'invalid_grant' }, { status: 400 }),
  )
  await vi.advanceTimersByTimeAsync(31_000)
  await flushPromises()
}

describe('useSessionExpired', () => {
  it('opens when the refresh token was refused and signs out on request', async () => {
    const context = await expiredSession()
    expect(context.wrapper.text()).toBe('closed')
    await refuseRenewal(context)
    expect(context.wrapper.text()).toBe('open')
    context.prompt().signOut()
    expect(context.session.signedIn.get()).toBe(false)
    expect(context.navigate).toHaveBeenCalledTimes(2)
    await flushPromises()
    expect(context.wrapper.text()).toBe('closed')
  })

  it('says why signing in again did not work, and closes once it did', async () => {
    const context = await expiredSession()
    await refuseRenewal(context)
    const popup = { location: { href: '' }, closed: false }
    vi.spyOn(window, 'open').mockReturnValue(null)
    await context.prompt().signInAgain()
    expect(context.prompt().failure.value).toContain('blocked')
    expect(context.prompt().working.value).toBe(false)

    vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window)
    const again = context.prompt().signInAgain()
    await vi.waitFor(() => expect(popup.location.href).not.toBe(''))
    const state = new URL(popup.location.href).searchParams.get('state')!
    context.network.mockResolvedValue(tokenResponse(jwt()))
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: window.location.origin,
        data: {
          type: 'opendatahub-oidc-answer',
          query: `?code=c&state=${state}`,
        },
      }),
    )
    await again
    await flushPromises()
    expect(context.wrapper.text()).toBe('closed')
    expect(context.prompt().failure.value).toBe('')
  })

  it('reports a window that was closed unanswered', async () => {
    const context = await expiredSession()
    await refuseRenewal(context)
    const popup = { location: { href: '' }, closed: true }
    vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window)
    const again = context.prompt().signInAgain()
    await vi.waitFor(() => expect(popup.location.href).not.toBe(''))
    await vi.advanceTimersByTimeAsync(1_100)
    await again
    expect(context.prompt().failure.value).toBe(
      'The sign-in window was closed.',
    )
  })
})
