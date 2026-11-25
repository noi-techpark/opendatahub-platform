import { describe, expect, it } from 'vitest'
import { authorizeUrl, logoutUrl } from './urls.ts'

const config = { issuer: 'https://sso.example/realms/noi', clientId: 'app' }

describe('authorizeUrl', () => {
  const request = {
    redirectUri: 'https://app/cb',
    state: 's',
    challenge: 'c',
  }

  it('builds an S256 authorization URL', () => {
    const url = new URL(authorizeUrl(config, request))
    expect(url.pathname).toBe('/realms/noi/protocol/openid-connect/auth')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: 'app',
      response_type: 'code',
      scope: 'openid',
      redirect_uri: 'https://app/cb',
      state: 's',
      code_challenge: 'c',
      code_challenge_method: 'S256',
    })
  })

  it('asks for the registration page with prompt=create, never with a silent request', () => {
    expect(
      new URL(
        authorizeUrl(config, { ...request, register: true }),
      ).searchParams.get('prompt'),
    ).toBe('create')
    expect(
      new URL(
        authorizeUrl(config, { ...request, register: true, silent: true }),
      ).searchParams.get('prompt'),
    ).toBe('none')
  })

  const allowedExtra = {
    ui_locales: 'it',
    login_hint: 'ada@example.org',
    kc_idp_hint: 'noi',
    acr_values: 'gold',
    max_age: '300',
  }
  const forbiddenExtra = {
    client_id: 'evil',
    redirect_uri: 'https://evil/cb',
    response_type: 'token',
    scope: 'admin',
    state: 'forged',
    code_challenge: 'forged',
    code_challenge_method: 'plain',
    prompt: 'login',
    audience: 'x',
    foo: 'bar',
  }

  it.each([false, true])(
    'takes the allowed extra parameters only (silent: %s)',
    (silent) => {
      const url = new URL(
        authorizeUrl(config, {
          ...request,
          silent,
          extra: { ...allowedExtra, ...forbiddenExtra },
        }),
      )
      expect(Object.fromEntries(url.searchParams)).toEqual({
        ...allowedExtra,
        client_id: 'app',
        response_type: 'code',
        scope: 'openid',
        redirect_uri: 'https://app/cb',
        state: 's',
        code_challenge: 'c',
        code_challenge_method: 'S256',
        ...(silent ? { prompt: 'none' } : {}),
      })
    },
  )

  it('asks for no login page when silent', () => {
    const silent = new URL(authorizeUrl(config, { ...request, silent: true }))
    expect(silent.searchParams.get('prompt')).toBe('none')
  })
})

describe('logoutUrl', () => {
  it('names the ID token, or the client when there is none', () => {
    const withToken = new URL(logoutUrl(config, 'id', 'https://app/'))
    expect(withToken.pathname).toBe(
      '/realms/noi/protocol/openid-connect/logout',
    )
    expect(withToken.searchParams.get('id_token_hint')).toBe('id')
    expect(withToken.searchParams.get('post_logout_redirect_uri')).toBe(
      'https://app/',
    )
    const without = new URL(logoutUrl(config, '', 'https://app/'))
    expect(without.searchParams.get('client_id')).toBe('app')
    expect(without.searchParams.has('id_token_hint')).toBe(false)
  })
})
