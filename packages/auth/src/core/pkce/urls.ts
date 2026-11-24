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
}

export function authorizeUrl(
  config: OidcConfig,
  request: AuthorizeRequest,
): string {
  const url = new URL(`${config.issuer}/protocol/openid-connect/auth`)
  url.search = new URLSearchParams({
    client_id: config.clientId,
    response_type: 'code',
    scope: 'openid',
    redirect_uri: request.redirectUri,
    state: request.state,
    code_challenge: request.challenge,
    code_challenge_method: 'S256',
    ...(request.silent ? { prompt: 'none' } : {}),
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
