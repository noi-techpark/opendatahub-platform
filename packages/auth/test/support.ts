import { vi } from 'vitest'
import {
  createSession,
  type AuthError,
  type SessionOptions,
} from '../src/core/index.ts'

export const issuer = 'https://auth.example/auth/realms/noi'
export const iamUrl = 'https://account.example'
export const apiUrl = 'https://catalog.example'

export function jwt(claims: Record<string, unknown> = {}): string {
  const encode = (value: unknown) =>
    btoa(JSON.stringify(value))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replace(/=+$/, '')
  return `${encode({ alg: 'none' })}.${encode({
    sub: 'user-1',
    preferred_username: 'carol',
    ...claims,
  })}.signature`
}

export function tokenResponse(
  accessToken: string,
  extra: Record<string, unknown> = {},
): Response {
  return Response.json({
    access_token: accessToken,
    refresh_token: 'refresh-1',
    id_token: 'id-token-1',
    expires_in: 300,
    ...extra,
  })
}

type Handler = (
  input: Request | string | URL,
  init?: RequestInit,
) => Promise<Response>

export function harness(options: Partial<SessionOptions> = {}) {
  const network = vi.fn<Handler>()
  const navigate = vi.fn<(url: string) => void>()
  const session = createSession({
    issuer,
    clientId: 'opendatahub-console',
    ssoTimeout: 4_000,
    apiOrigins: [apiUrl, iamUrl],
    fetch: network as typeof fetch,
    navigate,
    ...options,
  })

  /** Runs the whole code flow with the token endpoint answering `answer`. */
  async function signInWith(answer: Response, next = '/start') {
    await session.signIn(next)
    const target = new URL(navigate.mock.calls.at(-1)![0])
    network.mockResolvedValueOnce(answer)
    return session.completeLogin(
      new URLSearchParams({
        code: 'code-1',
        state: target.searchParams.get('state')!,
      }),
    )
  }

  return { session, network, navigate, signInWith }
}

/** What `attempt` rejects with, as an `AuthError`; fails when it resolves. */
export async function rejection(attempt: Promise<unknown>): Promise<AuthError> {
  try {
    await attempt
  } catch (error) {
    return error as AuthError
  }
  throw new Error('the attempt succeeded')
}

/** A hint cookie that lives in memory, with what was last written to it. */
export function memoryHint(initial: string | null = null) {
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
