import { decodeClaims } from './claims.ts'
import type { OidcConfig } from './urls.ts'

export interface TokenSet {
  accessToken: string
  refreshToken: string
  idToken: string
  expiresAt: number
}

interface TokenResponse {
  access_token?: string
  refresh_token?: string
  id_token?: string
  expires_in?: number
  error_description?: string
  error?: string
}

/**
 * A refused token request (the code or refresh token is no good) is final; a network failure or a
 * server error may pass, so only those are worth another attempt.
 */
export class TokenError extends Error {
  readonly refused: boolean

  constructor(message: string, refused: boolean) {
    super(message)
    this.name = 'TokenError'
    this.refused = refused
  }
}

async function tokenRequest(
  config: OidcConfig,
  form: Record<string, string>,
  fetcher: typeof fetch,
): Promise<TokenSet> {
  let response: Response
  try {
    response = await fetcher(`${config.issuer}/protocol/openid-connect/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: config.clientId, ...form }),
    })
  } catch {
    throw new TokenError('The sign-in service could not be reached.', false)
  }
  const body = (await response.json().catch(() => ({}))) as TokenResponse
  if (!response.ok || !body.access_token) {
    throw new TokenError(
      body.error_description || body.error || 'The sign-in was refused.',
      [400, 401, 403].includes(response.status),
    )
  }
  const subject = decodeClaims(body.access_token).sub
  if (typeof subject !== 'string' || subject === '') {
    throw new TokenError(
      'The sign-in service returned a token without a subject.',
      true,
    )
  }
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token ?? '',
    idToken: body.id_token ?? '',
    expiresAt: Date.now() + (body.expires_in ?? 60) * 1000,
  }
}

export function exchangeCode(
  config: OidcConfig,
  request: { code: string; verifier: string; redirectUri: string },
  fetcher: typeof fetch,
): Promise<TokenSet> {
  return tokenRequest(
    config,
    {
      grant_type: 'authorization_code',
      code: request.code,
      code_verifier: request.verifier,
      redirect_uri: request.redirectUri,
    },
    fetcher,
  )
}

export function refreshTokens(
  config: OidcConfig,
  refreshToken: string,
  fetcher: typeof fetch,
): Promise<TokenSet> {
  return tokenRequest(
    config,
    { grant_type: 'refresh_token', refresh_token: refreshToken },
    fetcher,
  )
}
