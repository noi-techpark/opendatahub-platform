export interface OidcConfig {
  issuer: string
  clientId: string
}

export interface AuthorizeRequest {
  redirectUri: string
  state: string
  challenge: string
  /**
   * Asks Keycloak to answer without showing a login page: with its session alive it returns a
   * code, otherwise the error `login_required`.
   */
  silent?: boolean
  /** Opens Keycloak's registration page instead of its login page (`prompt=create`). */
  register?: boolean
  /** Only the parameters of `extraAuthorizeParams` are taken; anything else is dropped. */
  extra?: Record<string, string>
}

/**
 * What an app may add to an authorization request: the display language, and hints that choose
 * who signs in and how. Nothing that decides the client, the redirect or the flow.
 */
export const extraAuthorizeParams = [
  'ui_locales',
  'login_hint',
  'kc_idp_hint',
  'acr_values',
  'max_age',
] as const

function allowed(extra: Record<string, string> = {}): Record<string, string> {
  return Object.fromEntries(
    extraAuthorizeParams
      .filter((name) => typeof extra[name] === 'string')
      .map((name) => [name, extra[name]!]),
  )
}

export function authorizeUrl(
  config: OidcConfig,
  request: AuthorizeRequest,
): string {
  const url = new URL(`${config.issuer}/protocol/openid-connect/auth`)
  url.search = new URLSearchParams({
    ...allowed(request.extra),
    client_id: config.clientId,
    response_type: 'code',
    scope: 'openid',
    redirect_uri: request.redirectUri,
    state: request.state,
    code_challenge: request.challenge,
    code_challenge_method: 'S256',
    ...(request.silent ? { prompt: 'none' } : {}),
    ...(request.register && !request.silent ? { prompt: 'create' } : {}),
  }).toString()
  return url.href
}

export function logoutUrl(
  config: OidcConfig,
  idToken: string,
  returnTo: string,
): string {
  const url = new URL(`${config.issuer}/protocol/openid-connect/logout`)
  const query = new URLSearchParams({ post_logout_redirect_uri: returnTo })
  if (idToken) query.set('id_token_hint', idToken)
  else query.set('client_id', config.clientId)
  url.search = query.toString()
  return url.href
}
