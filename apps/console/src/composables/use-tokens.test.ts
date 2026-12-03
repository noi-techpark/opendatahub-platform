import { createIamClient } from '@opendatahub/api'
import { createSession } from '@opendatahub/auth'
import { sessionPlugin } from '@opendatahub/auth/vue'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { appContextPlugin } from '../context.ts'
import { config, token } from '../../test/support.ts'
import { useTokens } from './use-tokens.ts'

const iamUrl = config.iamUrl

function jwt(name: string): string {
  const encode = (value: unknown) =>
    btoa(JSON.stringify(value)).replaceAll('=', '')
  return `${encode({ alg: 'none' })}.${encode({ sub: 'user-1', name })}.sig`
}

function tokenResponse(name: string, status = 200): Response {
  if (status !== 200)
    return Response.json({ error: 'invalid_grant' }, { status })
  return Response.json({
    access_token: jwt(name),
    refresh_token: 'refresh-1',
    expires_in: 60,
  })
}

/**
 * A session over a network where IAM accepts only the access token named `valid` and Keycloak's
 * token endpoint answers what `renewal` holds, so a lapsed access token is what the page meets.
 */
function setup() {
  const state = {
    valid: jwt('first'),
    renewal: [] as Array<Response | Error>,
    authorizations: [] as string[],
  }
  const network = vi.fn<typeof fetch>(async (input, init) => {
    const request = new Request(input, init)
    if (!request.url.startsWith(iamUrl)) {
      const next = state.renewal.shift()
      if (next instanceof Error) throw next
      if (!next) throw new Error('no answer prepared for the token endpoint')
      return next
    }
    const bearer = request.headers.get('Authorization') ?? ''
    state.authorizations.push(bearer)
    if (bearer !== `Bearer ${state.valid}`) {
      return Response.json(
        { error: 'unauthorized', message: 'token expired' },
        { status: 401 },
      )
    }
    return Response.json(request.url.endsWith('/v1/me/tokens') ? [token()] : [])
  })
  const navigate = vi.fn()
  const session = createSession({
    issuer: config.keycloak.issuer,
    clientId: config.keycloak.clientId,
    ssoTimeout: 4_000,
    apiOrigins: [iamUrl],
    fetch: network,
    navigate,
  })
  const iam = createIamClient(config, { fetch: session.fetch })

  async function signIn(): Promise<void> {
    await session.signIn('/')
    const flow = JSON.parse(sessionStorage.getItem('opendatahub-oidc-flow')!)
    state.renewal.unshift(tokenResponse('first'))
    await session.completeLogin(
      new URLSearchParams({ code: 'c', state: flow.state }),
    )
  }

  /** Signs in, lets the access token age past the renewal's grace, then opens the page. */
  async function open(): Promise<ReturnType<typeof useTokens>> {
    await signIn()
    await vi.advanceTimersByTimeAsync(20_000)
    let tokens!: ReturnType<typeof useTokens>
    mount(
      defineComponent({
        setup() {
          tokens = useTokens()
          return () => h('p')
        },
      }),
      {
        global: {
          plugins: [sessionPlugin(session), appContextPlugin({ config, iam })],
        },
      },
    )
    await vi.advanceTimersByTimeAsync(0)
    return tokens
  }

  return { state, session, open }
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  sessionStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('useTokens with a session whose access token lapses', () => {
  it('renews the token and lists again, without showing an error', async () => {
    vi.useFakeTimers()
    const { state, session, open } = setup()
    const tokens = await open()
    state.valid = jwt('second')
    state.renewal.push(tokenResponse('second'))
    await tokens.load()
    expect(tokens.status.value).toBe('ready')
    expect(tokens.tokens.value).toHaveLength(1)
    expect(session.accessToken.get()).toBe(jwt('second'))
    expect(state.authorizations.at(-1)).toBe(`Bearer ${jwt('second')}`)
  })

  it('says why when the renewal cannot reach Keycloak, and lists again once it can', async () => {
    vi.useFakeTimers()
    const { state, open } = setup()
    const tokens = await open()
    state.valid = jwt('second')
    state.renewal.push(new TypeError('Failed to fetch'))
    await tokens.load()
    expect(tokens.status.value).toBe('error')
    expect(tokens.failure.value).toMatchObject({ kind: 'http', status: 401 })
    expect(console.error).toHaveBeenCalled()

    state.renewal.push(tokenResponse('second'))
    await vi.advanceTimersByTimeAsync(15_000)
    expect(tokens.status.value).toBe('ready')
    expect(tokens.failure.value).toBeNull()
    expect(tokens.tokens.value).toHaveLength(1)
  })

  it('keeps the failure on screen while the person has to sign in again', async () => {
    vi.useFakeTimers()
    const { state, session, open } = setup()
    const tokens = await open()
    state.valid = jwt('second')
    state.renewal.push(tokenResponse('', 400))
    await tokens.load()
    expect(session.signInNeeded.get()).toBe(true)
    expect(tokens.status.value).toBe('error')
    expect(tokens.failure.value).toMatchObject({ kind: 'http', status: 401 })
  })
})
