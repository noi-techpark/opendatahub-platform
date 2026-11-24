import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSession } from '@opendatahub/auth'
import { carol, carolAccess, carolApps, meOf } from '../../test/support.ts'
import { createIdentity } from './identity.ts'

afterEach(() => sessionStorage.clear())

const config = { iamUrl: 'https://account.example' }

function jwt(subject: string): string {
  const encode = (value: unknown) =>
    btoa(JSON.stringify(value)).replaceAll('=', '')
  return `${encode({ alg: 'none' })}.${encode({ sub: subject })}.sig`
}

function setup() {
  const answers = new Map<string, () => Response>()
  let subject = 'u1'
  const network = vi.fn<typeof fetch>(async (input) => {
    const url = input instanceof Request ? input.url : String(input)
    const { pathname } = new URL(url)
    if (pathname.endsWith('/token')) {
      return Response.json({ access_token: jwt(subject), expires_in: 300 })
    }
    return answers.get(pathname)?.() ?? new Response(null, { status: 404 })
  })
  const session = createSession({
    issuer: 'https://auth.example/auth/realms/noi',
    clientId: 'opendatahub-console',
    apiOrigins: [config.iamUrl],
    fetch: network,
    navigate: () => {},
  })
  const signInAs = async (next: string) => {
    subject = next
    await session.signIn('/')
    const flow = JSON.parse(sessionStorage.getItem('opendatahub-oidc-flow')!)
    await session.completeLogin(
      new URLSearchParams({ code: 'c', state: flow.state }),
    )
  }
  const answer = (path: string, body: unknown) =>
    answers.set(path, () => Response.json(body))
  return { network, session, signInAs, answer }
}

function bearerOf(call: unknown[]): string | null {
  return (call[0] as Request).headers.get('Authorization')
}

describe('the tools of a session', () => {
  it('keeps only tools that open on the web', async () => {
    const { session, signInAs, answer } = setup()
    const [tool] = carolApps
    answer('/v1/me/apps', [
      tool,
      { ...tool, id: 'a', url: 'javascript:alert(1)' },
      { ...tool, id: 'b', url: 'data:text/html,x' },
      { ...tool, id: 'c', url: '/relative' },
    ])
    const identity = createIdentity({ session, config })
    await signInAs('u1')
    await identity.apps.load()
    expect(identity.apps.data.get()).toEqual([tool])
  })
})

describe('the identity of a session', () => {
  it('reads what IAM says with the session bearer and forgets it on sign-out', async () => {
    const { network, session, signInAs, answer } = setup()
    answer('/v1/me', carol)
    answer('/v1/me/apps', carolApps)
    answer('/v1/me/access', carolAccess)
    const identity = createIdentity({ session, config })
    await signInAs('u1')
    await Promise.all([
      identity.me.load(),
      identity.apps.load(),
      identity.access.load(),
    ])
    const requests = network.mock.calls.slice(-3)
    expect(requests.map((call) => (call[0] as Request).url).sort()).toEqual([
      `${config.iamUrl}/v1/me`,
      `${config.iamUrl}/v1/me/access`,
      `${config.iamUrl}/v1/me/apps`,
    ])
    expect(requests.map(bearerOf)).toEqual(Array(3).fill(`Bearer ${jwt('u1')}`))
    expect(identity.hasRole('opendatahub-catalog', 'pipeline-author')).toBe(
      true,
    )
    expect(identity.apps.data.get()).toEqual(carolApps)
    session.signOut()
    expect(identity.me.data.get()).toBeNull()
    expect(identity.access.status.get()).toBe('idle')
    expect(identity.hasRole('opendatahub-catalog', 'pipeline-author')).toBe(
      false,
    )
    identity.dispose()
  })

  it('reads again for the new user when the user changes under an open page', async () => {
    const { network, session, signInAs, answer } = setup()
    const identity = createIdentity({ session, config })
    answer('/v1/me', meOf('u1'))
    await signInAs('u1')
    await identity.me.load()
    answer('/v1/me', meOf('u2'))
    await signInAs('u2')
    await vi.waitFor(() => expect(identity.me.data.get()?.username).toBe('u2'))
    expect(bearerOf(network.mock.calls.at(-1)!)).toBe(`Bearer ${jwt('u2')}`)
    expect(identity.apps.status.get()).toBe('idle')
  })

  it('drops the old user data as soon as the session ends, before any later end listener runs', async () => {
    const { session, signInAs, answer } = setup()
    const identity = createIdentity({ session, config })
    answer('/v1/me', meOf('u1'))
    await signInAs('u1')
    await identity.me.load()
    const seen: unknown[] = []
    session.onEnd(() => seen.push(identity.me.data.get()))
    answer('/v1/me', meOf('u2'))
    await signInAs('u2')
    expect(seen).toEqual([null])
    await vi.waitFor(() => expect(identity.me.data.get()?.username).toBe('u2'))
  })

  it('does not read anything nobody asked for', async () => {
    const { network, session, signInAs } = setup()
    createIdentity({ session, config })
    await signInAs('u1')
    await signInAs('u2')
    expect(network).toHaveBeenCalledTimes(2)
  })
})
