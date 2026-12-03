import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createSession,
  createState,
  type SessionStatus,
} from '@opendatahub/auth'
import { carol, carolAccess, carolApps, meOf } from '../../test/support.ts'
import { createIdentity } from './identity.ts'

afterEach(() => sessionStorage.clear())

const config = { iamUrl: 'https://account.example' }

function jwt(subject: string): string {
  const encode = (value: unknown) =>
    btoa(JSON.stringify(value)).replaceAll('=', '')
  return `${encode({ alg: 'none' })}.${encode({ sub: subject })}.sig`
}

function setup(hint: string | null = null) {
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
    ssoTimeout: 4_000,
    hint: memoryHint(hint),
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

function memoryHint(initial: string | null) {
  let value = initial
  return {
    get: () => value,
    set: (next: string) => {
      value = next
    },
    clear: () => {
      value = null
    },
  }
}

function memoryStorage(): () => Storage {
  const data = new Map<string, string>()
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  } as Storage
  return () => storage
}

const entry = (subject: string, nonce: string, name = 'Carol Dev') =>
  JSON.stringify({ subject, nonce, name })
const key = 'opendatahub.identity.name'

describe('the name an origin remembers for the account corner', () => {
  it('keeps the name IAM gave, with the nonce of the sign-in, and shows it on the next load while that nonce is the hint', async () => {
    const storage = memoryStorage()
    const first = setup()
    first.answer('/v1/me', { ...carol, name: 'Carol Dev' })
    const identity = createIdentity({ session: first.session, config, storage })
    await first.signInAs('u1')
    await identity.me.load()
    expect(identity.cachedName.get()).toBe('Carol Dev')
    const nonce = first.session.hint()!
    expect(JSON.parse(storage().getItem(key)!)).toMatchObject({ nonce })

    const next = setup(nonce)
    const reloaded = createIdentity({ session: next.session, config, storage })
    expect(next.session.status.get()).toBe('checking')
    expect(reloaded.cachedName.get()).toBe('Carol Dev')
  })

  it('does not believe a name kept for another sign-in, and forgets it', () => {
    const storage = memoryStorage()
    storage().setItem(key, entry('u1', 'nonce-of-a-sign-in-before'))
    const { session } = setup('nonce-of-the-sign-in-now')
    const identity = createIdentity({ session, config, storage })
    expect(identity.cachedName.get()).toBe('')
    expect(storage().getItem(key)).toBeNull()
  })

  it('remembers none without a hint', () => {
    const storage = memoryStorage()
    storage().setItem(key, entry('u1', 'nonce'))
    const { session } = setup()
    const identity = createIdentity({ session, config, storage })
    expect(identity.cachedName.get()).toBe('')
    expect(storage().getItem(key)).toBeNull()
  })

  it('forgets it at sign-out', async () => {
    const storage = memoryStorage()
    const { session, signInAs, answer } = setup()
    answer('/v1/me', { ...carol, name: 'Carol Dev' })
    const identity = createIdentity({ session, config, storage })
    await signInAs('u1')
    await identity.me.load()
    session.signOut()
    expect(identity.cachedName.get()).toBe('')
    expect(storage().getItem(key)).toBeNull()
  })

  describe('as the check of the hint ends', () => {
    function fakeSession(hint: string) {
      const status = createState<SessionStatus>('checking')
      const subject = createState('')
      const lapsed = new Set<() => void>()
      const rotate = vi.fn()
      const session = {
        status,
        subject,
        hint: () => hint,
        heldHint: () => (status.get() === 'signed-in' ? hint : null),
        rotateHint: rotate,
        fetch: (() => {}) as unknown as typeof fetch,
        onEnd: () => () => {},
        onLapse: (listener: () => void) => {
          lapsed.add(listener)
          return () => lapsed.delete(listener)
        },
      }
      return {
        session,
        status,
        subject,
        rotate,
        lapse: () => lapsed.forEach((l) => l()),
      }
    }

    it('writes nothing when the cookie is not the nonce of the sign-in that is held', async () => {
      const storage = memoryStorage()
      const { session, status, subject } = fakeSession(
        'nonce-in-the-cookie-now',
      )
      session.heldHint = () => 'nonce-of-the-sign-in-held'
      const iam = { me: async () => ({ ...carol, name: 'Carol Dev' }) }
      const identity = createIdentity({
        session,
        config,
        storage,
        iam: iam as never,
      })
      subject.set('u1')
      status.set('signed-in')
      await identity.me.load()
      expect(storage().getItem(key)).toBeNull()
      session.heldHint = () => 'nonce-in-the-cookie-now'
      await identity.me.reload()
      expect(JSON.parse(storage().getItem(key)!)).toMatchObject({
        nonce: 'nonce-in-the-cookie-now',
      })
    })

    it('keeps it when Keycloak could not be asked: the session is not held, nothing was answered', () => {
      const storage = memoryStorage()
      storage().setItem(key, entry('u1', 'nonce'))
      const { session, status } = fakeSession('nonce')
      const identity = createIdentity({ session, config, storage })
      status.set('signed-out')
      expect(identity.cachedName.get()).toBe('Carol Dev')
      expect(storage().getItem(key)).not.toBeNull()
    })

    it('forgets it when Keycloak answered that it holds no session', () => {
      const storage = memoryStorage()
      storage().setItem(key, entry('u1', 'nonce'))
      const { session, status, lapse } = fakeSession('nonce')
      const identity = createIdentity({ session, config, storage })
      lapse()
      status.set('signed-out')
      expect(identity.cachedName.get()).toBe('')
      expect(storage().getItem(key)).toBeNull()
    })

    it('keeps it for the same person the check finds, which continues the sign-in the nonce names', () => {
      const storage = memoryStorage()
      storage().setItem(key, entry('u1', 'nonce'))
      const { session, status, subject, rotate } = fakeSession('nonce')
      const identity = createIdentity({ session, config, storage })
      subject.set('u1')
      status.set('signed-in')
      expect(identity.cachedName.get()).toBe('Carol Dev')
      expect(rotate).not.toHaveBeenCalled()
    })

    it('forgets it and asks for a nonce of its own when the person the check finds is another’s than the nonce was for', () => {
      const storage = memoryStorage()
      storage().setItem(key, entry('u1', 'nonce'))
      const { session, status, subject, rotate } = fakeSession('nonce')
      const identity = createIdentity({ session, config, storage })
      subject.set('u2')
      status.set('signed-in')
      expect(identity.cachedName.get()).toBe('')
      expect(rotate).toHaveBeenCalledOnce()
    })
  })

  it('forgets it when another person turns out to be signed in, who is never shown it', async () => {
    const storage = memoryStorage()
    storage().setItem(key, entry('u1', 'nonce'))
    const { session, signInAs } = setup('nonce')
    const identity = createIdentity({ session, config, storage })
    expect(identity.cachedName.get()).toBe('Carol Dev')
    await signInAs('u2')
    expect(identity.cachedName.get()).toBe('')
  })
})
