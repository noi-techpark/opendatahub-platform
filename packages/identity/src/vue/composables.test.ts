import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { createSession } from '@opendatahub/auth'
import { sessionPlugin } from '@opendatahub/auth/vue'
import { carol, carolAccess, carolApps } from '../../test/support.ts'
import { createIdentity } from '../core/index.ts'
import { useAccess, useApps, useMe } from './composables.ts'
import { identityPlugin, useIdentity } from './plugin.ts'

afterEach(() => sessionStorage.clear())

const iamUrl = 'https://account.example'

function jwt(): string {
  const encode = (value: unknown) =>
    btoa(JSON.stringify(value)).replaceAll('=', '')
  return `${encode({ alg: 'none' })}.${encode({ sub: 'user-1' })}.sig`
}

const answers: Record<string, unknown> = {
  '/v1/me': carol,
  '/v1/me/apps': carolApps,
  '/v1/me/access': carolAccess,
}

function setup() {
  const network = vi.fn<typeof fetch>(async (input) => {
    const url = input instanceof Request ? input.url : String(input)
    const path = new URL(url).pathname
    return path in answers
      ? Response.json(answers[path])
      : Response.json({ access_token: jwt(), expires_in: 300 })
  })
  const session = createSession({
    issuer: 'https://auth.example/auth/realms/noi',
    clientId: 'opendatahub-console',
    ssoTimeout: 4_000,
    apiOrigins: [iamUrl],
    fetch: network,
    navigate: () => {},
  })
  const identity = createIdentity({ session, config: { iamUrl } })
  const signIn = async () => {
    await session.signIn('/')
    const state = JSON.parse(
      sessionStorage.getItem('opendatahub-oidc-flow')!,
    ).state
    await session.completeLogin(new URLSearchParams({ code: 'c', state }))
  }
  return { network, session, identity, signIn }
}

describe('the identity composables', () => {
  it('read IAM with the bearer once signed in, and drop it on sign-out', async () => {
    const { network, session, identity, signIn } = setup()
    let me!: ReturnType<typeof useMe>
    let apps!: ReturnType<typeof useApps>
    let access!: ReturnType<typeof useAccess>
    const wrapper = mount(
      defineComponent({
        setup() {
          me = useMe()
          apps = useApps()
          access = useAccess()
          return () =>
            h(
              'p',
              [
                me.data.value?.username ?? 'nobody',
                apps.data.value?.length ?? 0,
                access.hasRole('opendatahub-catalog', 'pipeline-author')
                  ? 'author'
                  : 'none',
              ].join(' '),
            )
        },
      }),
      {
        global: { plugins: [sessionPlugin(session), identityPlugin(identity)] },
      },
    )
    expect(wrapper.text()).toBe('nobody 0 none')
    expect(network).not.toHaveBeenCalled()

    await signIn()
    await vi.waitFor(() =>
      expect([me.ready.value, apps.ready.value, access.ready.value]).toEqual([
        true,
        true,
        true,
      ]),
    )
    const request = network.mock.calls.at(-1)![0] as Request
    expect(request.headers.get('Authorization')).toBe(`Bearer ${jwt()}`)
    await nextTick()
    expect(wrapper.text()).toBe('carol 1 author')
    expect(access.rolesOf('opendatahub-catalog')).toEqual(['pipeline-author'])

    session.signOut()
    await nextTick()
    expect(me.data.value).toBeNull()
    expect(wrapper.text()).toBe('nobody 0 none')
  })

  it('explain what is missing when the plugin is not installed', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(() =>
      mount(
        defineComponent({
          setup() {
            useIdentity()
            return () => null
          },
        }),
      ),
    ).toThrow('No identity')
  })
})
