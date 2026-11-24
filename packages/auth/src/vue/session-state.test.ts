import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { harness, jwt, tokenResponse } from '../../test/support.ts'
import { useAccessToken, useSignOut } from './composables.ts'
import { sessionPlugin, useSession } from './plugin.ts'
import { useSessionState } from './session-state.ts'

afterEach(() => sessionStorage.clear())

describe('the session in components', () => {
  it('follows who is signed in and the token, and signs out', async () => {
    const context = harness()
    let state!: ReturnType<typeof useSessionState>
    let token!: ReturnType<typeof useAccessToken>
    let signOut!: () => void
    const wrapper = mount(
      defineComponent({
        setup() {
          state = useSessionState()
          token = useAccessToken()
          signOut = useSignOut()
          return () => h('p', state.user.value || 'nobody')
        },
      }),
      { global: { plugins: [sessionPlugin(context.session)] } },
    )
    expect(wrapper.text()).toBe('nobody')
    const access = jwt({ preferred_username: 'erin' })
    await context.signInWith(tokenResponse(access))
    await nextTick()
    expect(wrapper.text()).toBe('erin')
    expect(token.value).toBe(access)
    expect(state.signedIn.value).toBe(true)
    signOut()
    await nextTick()
    expect(wrapper.text()).toBe('nobody')
    expect(token.value).toBe('')
  })

  it('shares one set of refs per session', () => {
    const context = harness()
    const seen: unknown[] = []
    for (let i = 0; i < 2; i++) {
      mount(
        defineComponent({
          setup() {
            seen.push(useSessionState())
            return () => null
          },
        }),
        { global: { plugins: [sessionPlugin(context.session)] } },
      )
    }
    expect(seen[0]).toBe(seen[1])
  })

  it('explains what is missing when the plugin is not installed', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(() =>
      mount(
        defineComponent({
          setup() {
            useSession()
            return () => null
          },
        }),
      ),
    ).toThrow('No session')
  })
})
