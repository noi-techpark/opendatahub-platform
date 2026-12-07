import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  apiUrl,
  harness,
  jwt,
  memoryHint,
  tokenResponse,
} from '../../../test/support.ts'

const holder = document.createElement('div')
const frameWindow = {} as Window

beforeEach(() => {
  vi.spyOn(document.body, 'append').mockImplementation((...nodes) =>
    holder.append(...nodes),
  )
  vi.spyOn(HTMLIFrameElement.prototype, 'contentWindow', 'get').mockReturnValue(
    frameWindow,
  )
})

afterEach(() => {
  sessionStorage.clear()
  holder.replaceChildren()
  window.history.replaceState(null, '', '/')
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const frame = () => holder.querySelector('iframe')
const quiet = { announce: false }

function answer(query: string) {
  window.dispatchEvent(
    new MessageEvent('message', {
      origin: window.location.origin,
      source: frameWindow,
      data: `${window.location.origin}/silent-check-sso.html${query}`,
    }),
  )
}

async function checking(options: Parameters<typeof harness>[0] = {}) {
  const context = harness(options)
  const done = context.session.checkSso(quiet)
  await vi.waitFor(() => expect(frame()).not.toBeNull(), { interval: 1 })
  const state = new URL(frame()!.src).searchParams.get('state')!
  return { ...context, done, state }
}

describe('the status of the session', () => {
  it('starts signed out without a hint, and checking with one', () => {
    expect(harness().session.status.get()).toBe('signed-out')
    expect(harness({ hint: memoryHint('1') }).session.status.get()).toBe(
      'checking',
    )
  })

  it('sets the hint when a session is established, and clears it at sign-out', async () => {
    const hint = memoryHint()
    const { session, signInWith } = harness({ hint })
    await signInWith(tokenResponse(jwt()))
    expect(session.status.get()).toBe('signed-in')
    expect(hint.get()).not.toBeNull()
    session.signOut()
    expect(session.status.get()).toBe('signed-out')
    expect(hint.get()).toBeNull()
  })

  it('becomes signed in when the check finds a session although no hint said so', async () => {
    const hint = memoryHint()
    const context = await checking({ hint })
    context.network.mockResolvedValueOnce(tokenResponse(jwt()))
    answer(`?code=c&state=${context.state}`)
    await context.done
    expect(context.session.status.get()).toBe('signed-in')
    expect(hint.get()).not.toBeNull()
  })

  it('settles to signed out, and drops the hint, when Keycloak holds no session', async () => {
    const hint = memoryHint('1')
    const context = await checking({ hint })
    expect(context.session.status.get()).toBe('checking')
    answer(`?error=login_required&state=${context.state}`)
    await context.done
    expect(context.session.status.get()).toBe('signed-out')
    expect(hint.get()).toBeNull()
  })

  it('settles to signed out but keeps the hint when Keycloak cannot be asked', async () => {
    vi.useFakeTimers()
    const hint = memoryHint('1')
    const context = harness({ hint })
    const done = context.session.checkSso(quiet)
    await vi.waitFor(() => expect(frame()).not.toBeNull(), { interval: 1 })
    await vi.advanceTimersByTimeAsync(4_000)
    await expect(done).resolves.toBe('unreachable')
    expect(context.session.status.get()).toBe('signed-out')
    expect(hint.get()).toBe('1')
  })

  it('settles a framed page, which never asks', async () => {
    vi.spyOn(window, 'top', 'get').mockReturnValue({} as Window)
    const context = harness({ hint: memoryHint('1') })
    await context.session.checkSso(quiet)
    expect(context.session.status.get()).toBe('signed-out')
  })

  it('stays checking on the callback page until the sign-in completes, or fails', async () => {
    const hint = memoryHint('1')
    const context = harness({ hint })
    await context.session.signIn('/here')
    const { state } = JSON.parse(
      sessionStorage.getItem('opendatahub-oidc-flow')!,
    )
    window.history.replaceState(
      null,
      '',
      `/auth/callback?code=c&state=${state}`,
    )
    await context.session.checkSso(quiet)
    expect(context.session.status.get()).toBe('checking')
    await context.session
      .completeLogin(new URLSearchParams({ error: 'access_denied', state }))
      .catch(() => undefined)
    expect(context.session.status.get()).toBe('signed-out')
  })

  it('holds a request for an API until the check has its answer, then sends the token that came', async () => {
    const context = await checking({ hint: memoryHint('1') })
    const bodies: Array<string | null> = []
    context.network.mockImplementation(async (input, init) => {
      const request = new Request(input as RequestInfo, init)
      bodies.push(request.headers.get('Authorization'))
      return tokenResponse(jwt())
    })
    const sent = context.session.fetch(`${apiUrl}/v1/collections`)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(bodies).toEqual([])
    answer(`?code=c&state=${context.state}`)
    await sent
    expect(bodies.at(-1)).toMatch(/^Bearer /)
    expect(context.session.status.get()).toBe('signed-in')
  })
})

describe('the hint is a nonce of each sign-in', () => {
  it('is a new random value at every sign-in the person makes, and names nobody', async () => {
    const hint = memoryHint()
    const first = harness({ hint })
    await first.signInWith(tokenResponse(jwt({ sub: 'user-1' })))
    const one = hint.get()
    expect(one).toMatch(/^[A-Za-z0-9_-]{16,}$/)
    expect(one).not.toContain('user-1')
    first.session.signOut()
    const second = harness({ hint })
    await second.signInWith(tokenResponse(jwt({ sub: 'user-1' })))
    expect(hint.get()).not.toBe(one)
  })

  it('stays the same when the session is renewed or found by the check, which continue the sign-in', async () => {
    const hint = memoryHint('nonce-of-this-sign-in')
    const context = await checking({ hint })
    context.network.mockResolvedValueOnce(tokenResponse(jwt()))
    answer(`?code=c&state=${context.state}`)
    await context.done
    expect(hint.get()).toBe('nonce-of-this-sign-in')
    expect(context.session.hint()).toBe('nonce-of-this-sign-in')
  })

  it('is made when the check finds a session although none was hinted', async () => {
    const hint = memoryHint()
    const context = await checking({ hint })
    context.network.mockResolvedValueOnce(tokenResponse(jwt()))
    answer(`?code=c&state=${context.state}`)
    await context.done
    expect(hint.get()).toMatch(/^[A-Za-z0-9_-]{16,}$/)
  })
})

describe('what an answer of Keycloak does to what was remembered', () => {
  it.each([
    ['login_required', 'signed-out'],
    ['access_denied', 'refused'],
  ] as const)(
    'clears the hint and tells those who remembered, when it answers %s',
    async (error, outcome) => {
      const hint = memoryHint('n')
      const context = await checking({ hint })
      const lapsed = vi.fn()
      context.session.onLapse(lapsed)
      answer(`?error=${error}&state=${context.state}`)
      await expect(context.done).resolves.toBe(outcome)
      expect(hint.get()).toBeNull()
      expect(lapsed).toHaveBeenCalledOnce()
    },
  )

  it('keeps all of it when Keycloak cannot be asked', async () => {
    vi.useFakeTimers()
    const hint = memoryHint('n')
    const context = harness({ hint })
    const lapsed = vi.fn()
    context.session.onLapse(lapsed)
    const done = context.session.checkSso(quiet)
    await vi.waitFor(() => expect(frame()).not.toBeNull(), { interval: 1 })
    await vi.advanceTimersByTimeAsync(4_000)
    await done
    expect(hint.get()).toBe('n')
    expect(lapsed).not.toHaveBeenCalled()
  })

  it('settles when the window leaves to finish a sign-out', async () => {
    sessionStorage.setItem('opendatahub-oidc-signing-out', 'n')
    const context = await checking({ hint: memoryHint('n') })
    context.network.mockResolvedValueOnce(tokenResponse(jwt()))
    answer(`?code=c&state=${context.state}`)
    await expect(context.done).resolves.toBe('leaving')
    expect(context.session.status.get()).toBe('signed-out')
  })
})

describe('signing out while the hint is being checked', () => {
  it('signs out: the check under way ends Keycloak’s session instead of adopting it', async () => {
    const hint = memoryHint('n')
    const context = await checking({ hint })
    context.session.signOut()
    expect(context.session.status.get()).toBe('signed-out')
    expect(hint.get()).toBeNull()
    context.network.mockResolvedValueOnce(tokenResponse(jwt()))
    answer(`?code=c&state=${context.state}`)
    await expect(context.done).resolves.toBe('leaving')
    expect(context.session.signedIn.get()).toBe(false)
    expect(context.navigate).toHaveBeenCalledOnce()
    expect(new URL(context.navigate.mock.calls[0]![0]).pathname).toContain(
      '/logout',
    )
  })

  it('leaves the marker for the next load when the check could not answer', async () => {
    vi.useFakeTimers()
    const context = harness({ hint: memoryHint('n') })
    const done = context.session.checkSso(quiet)
    await vi.waitFor(() => expect(frame()).not.toBeNull(), { interval: 1 })
    context.session.signOut()
    await vi.advanceTimersByTimeAsync(4_000)
    await done
    expect(sessionStorage.getItem('opendatahub-oidc-signing-out')).toBe('n')
  })
})

describe('one check at a time', () => {
  it('shares the check that is running with a second call', async () => {
    const context = await checking()
    const again = context.session.checkSso(quiet)
    answer(`?error=login_required&state=${context.state}`)
    await expect(Promise.all([context.done, again])).resolves.toEqual([
      'signed-out',
      'signed-out',
    ])
    expect(holder.querySelectorAll('iframe')).toHaveLength(0)
  })
})

describe('a request held while the hint is checked', () => {
  it('is sent anonymously when the session turns out to be gone, like any request of a signed-out session', async () => {
    const context = await checking({ hint: memoryHint('n') })
    const sent: Array<string | null> = []
    context.network.mockImplementation(async (input, init) => {
      sent.push(
        new Request(input as RequestInfo, init).headers.get('Authorization'),
      )
      return new Response(null, { status: 401 })
    })
    const request = context.session.fetch(`${apiUrl}/v1/collections`)
    answer(`?error=login_required&state=${context.state}`)
    await request
    expect(sent).toEqual([null])
  })
})

describe('the marker of a sign-out that did not arrive', () => {
  const key = 'opendatahub-oidc-signing-out'

  it('is the nonce of the sign-in that was being signed out', async () => {
    const hint = memoryHint()
    const context = harness({ hint })
    await context.signInWith(tokenResponse(jwt()))
    const nonce = hint.get()
    context.session.signOut()
    expect(sessionStorage.getItem(key)).toBe(nonce)
  })

  it('is dropped, and the session adopted, by a load whose hint is another sign-in’s', async () => {
    sessionStorage.setItem(key, 'nonce-of-the-sign-in-signed-out')
    const hint = memoryHint('nonce-of-a-sign-in-made-since')
    const context = await checking({ hint })
    context.network.mockResolvedValueOnce(tokenResponse(jwt()))
    answer(`?code=c&state=${context.state}`)
    await expect(context.done).resolves.toBe('signed-in')
    expect(sessionStorage.getItem(key)).toBeNull()
  })

  it('is cleared when Keycloak refuses the check, as when it answers no session', async () => {
    sessionStorage.setItem(key, 'n')
    const context = await checking({ hint: memoryHint('n') })
    answer(`?error=access_denied&state=${context.state}`)
    await expect(context.done).resolves.toBe('refused')
    expect(sessionStorage.getItem(key)).toBeNull()
  })
})

describe('the nonce of the sign-in that is held', () => {
  it('is a new one when another person is adopted over the one held', async () => {
    const hint = memoryHint()
    const context = harness({ hint })
    await context.signInWith(tokenResponse(jwt({ sub: 'user-1' })))
    const first = hint.get()
    await context.signInWith(tokenResponse(jwt({ sub: 'user-2' })))
    expect(hint.get()).not.toBe(first)
    expect(context.session.heldHint()).toBe(hint.get())
  })

  it('stays the held one at a renewal, whatever the cookie says by then', async () => {
    vi.useFakeTimers()
    const hint = memoryHint()
    const context = harness({ hint })
    await context.signInWith(tokenResponse(jwt(), { expires_in: 60 }))
    const held = context.session.heldHint()
    hint.set('nonce-another-app-wrote')
    context.network.mockResolvedValueOnce(
      tokenResponse(jwt(), { expires_in: 60 }),
    )
    await vi.advanceTimersByTimeAsync(31_000)
    expect(context.session.heldHint()).toBe(held)
    expect(hint.get()).toBe('nonce-another-app-wrote')
  })

  it('can be replaced by the session, for what is remembered under the old one is not believed', async () => {
    const hint = memoryHint()
    const context = harness({ hint })
    await context.signInWith(tokenResponse(jwt()))
    const first = hint.get()
    context.session.rotateHint()
    expect(hint.get()).not.toBe(first)
    expect(context.session.heldHint()).toBe(hint.get())
  })
})

describe('the callback while its answer is being completed', () => {
  async function arrive(options: Parameters<typeof harness>[0] = {}) {
    const context = harness(options)
    await context.session.signIn('/here')
    const { state } = JSON.parse(
      sessionStorage.getItem('opendatahub-oidc-flow')!,
    )
    window.history.replaceState(
      null,
      '',
      `/auth/callback?code=c&state=${state}`,
    )
    return { ...context, state }
  }

  it('lets nothing else ask Keycloak until the exchange has ended', async () => {
    const context = await arrive()
    let release!: (response: Response) => void
    context.network.mockReturnValueOnce(
      new Promise<Response>((resolve) => (release = resolve)),
    )
    const completing = context.session.completeLogin(
      new URLSearchParams(window.location.search),
    )
    window.history.replaceState(null, '', '/auth/callback')
    expect(context.session.signInPending()).toBe(true)
    await expect(context.session.checkSso(quiet)).resolves.toBe('skipped')
    release(tokenResponse(jwt()))
    await completing
    expect(context.session.signInPending()).toBe(false)
  })

  it('gives up on a token endpoint that does not answer within the timeout', async () => {
    const context = await arrive({ hint: memoryHint('n') })
    vi.useFakeTimers()
    context.network.mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          )
        }),
    )
    const completing = context.session
      .completeLogin(new URLSearchParams(window.location.search))
      .catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(4_000)
    await expect(completing).resolves.toMatchObject({ code: 'unreachable' })
    expect(context.session.status.get()).toBe('signed-out')
  })

  it('clears the hint when Keycloak refuses, and only settles when it could not be asked', async () => {
    const refused = await arrive({ hint: memoryHint('n') })
    const lapsed = vi.fn()
    refused.session.onLapse(lapsed)
    await refused.session
      .completeLogin(
        new URLSearchParams({ error: 'access_denied', state: refused.state }),
      )
      .catch(() => undefined)
    expect(lapsed).toHaveBeenCalledOnce()

    const hint = memoryHint('n')
    const failed = await arrive({ hint })
    const stillLapsed = vi.fn()
    failed.session.onLapse(stillLapsed)
    failed.network.mockRejectedValueOnce(new TypeError('offline'))
    await failed.session
      .completeLogin(new URLSearchParams({ code: 'c', state: failed.state }))
      .catch(() => undefined)
    expect(stillLapsed).not.toHaveBeenCalled()
    expect(hint.get()).toBe('n')
    expect(failed.session.status.get()).toBe('signed-out')
  })
})

describe('what Keycloak’s answers mean for the notice', () => {
  it.each(['server_error', 'temporarily_unavailable'])(
    'counts %s as Keycloak being unreachable, which keeps what was remembered',
    async (error) => {
      const hint = memoryHint('n')
      const context = await checking({ hint })
      const lapsed = vi.fn()
      context.session.onLapse(lapsed)
      answer(`?error=${error}&state=${context.state}`)
      await expect(context.done).resolves.toBe('unreachable')
      expect(hint.get()).toBe('n')
      expect(lapsed).not.toHaveBeenCalled()
    },
  )

  it('is cleared when Keycloak then answers that it holds no session', async () => {
    vi.useFakeTimers()
    const context = harness({ hint: memoryHint('n') })
    const first = context.session.checkSso({ announce: true })
    await vi.waitFor(() => expect(frame()).not.toBeNull(), { interval: 1 })
    await vi.advanceTimersByTimeAsync(4_000)
    await first
    expect(context.session.notice.get()).not.toBeNull()
    vi.useRealTimers()
    const again = context.session.checkSso({ announce: true })
    await vi.waitFor(() => expect(frame()).not.toBeNull(), { interval: 1 })
    answer(
      `?error=login_required&state=${new URL(frame()!.src).searchParams.get('state')}`,
    )
    await again
    expect(context.session.notice.get()).toBeNull()
  })
})
