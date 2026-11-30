import type { AppConfig } from '@opendatahub/config'
import type { ClientOptions } from '../options.ts'
import {
  IamError,
  type AccountCapabilities,
  type ApiAccess,
  type ApiClient,
  type ApiToken,
  type App,
  type IamClient,
  type CreatedApiToken,
  type Me,
  type PasswordChanged,
  type Preferences,
  type StoredData,
  type UserData,
} from './types.ts'

export function createIamClient(
  config: Pick<AppConfig, 'iamUrl'>,
  options: ClientOptions = {},
): IamClient {
  const send = options.fetch ?? ((input, init) => fetch(input, init))

  async function call(
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<Response> {
    const response = await send(`${config.iamUrl}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...headers,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    if (response.ok) return response
    const problem = (await response.json().catch(() => ({}))) as {
      error?: string
      message?: string
    }
    throw new IamError(
      response.status,
      problem.error ?? 'error',
      problem.message ?? `IAM answered ${response.status}.`,
    )
  }

  async function stored(response: Response): Promise<StoredData> {
    // A proxy may weaken the validator; IAM reads W/"n" as "n", so the version is kept strong.
    const version = (response.headers.get('ETag') ?? '').replace(/^W\//, '')
    if (!version) {
      throw new IamError(
        response.status,
        'no_version',
        'IAM sent no version (ETag) for the namespace; a write could not be made safely.',
      )
    }
    return { data: (await response.json()) as UserData, version }
  }

  const namespace = (name: string) => `/v1/me/data/${encodeURIComponent(name)}`

  return {
    async me() {
      return (await (await call('GET', '/v1/me')).json()) as Me
    },
    async changeName(change) {
      return (await (await call('PATCH', '/v1/me', change)).json()) as Me
    },
    async accountCapabilities() {
      return (await (
        await call('GET', '/v1/me/account')
      ).json()) as AccountCapabilities
    },
    async changePassword(change) {
      return (await (
        await call('PUT', '/v1/me/password', change)
      ).json()) as PasswordChanged
    },
    async changeEmail(change) {
      await call('POST', '/v1/me/email', change)
    },
    async confirmEmail(token) {
      return (await (
        await call('POST', '/v1/me/email/confirm', { token })
      ).json()) as Me
    },
    async putPreferences(preferences) {
      const response = await call('PUT', '/v1/me/preferences', preferences)
      return (await response.json()) as Preferences
    },
    async apps() {
      const apps = await (await call('GET', '/v1/me/apps')).json()
      return ((apps ?? []) as App[]).map((app) => ({
        ...app,
        description: app.description ?? {},
      }))
    },
    async access() {
      const access = await (await call('GET', '/v1/me/access')).json()
      return (access ?? []) as ApiAccess[]
    },
    async apis() {
      const apis = await (await call('GET', '/v1/apis')).json()
      return (apis ?? []) as ApiClient[]
    },
    async listTokens() {
      const tokens = await (await call('GET', '/v1/me/tokens')).json()
      return (tokens ?? []) as ApiToken[]
    },
    async createToken(token) {
      const response = await call('POST', '/v1/me/tokens', token)
      return (await response.json()) as CreatedApiToken
    },
    async revokeToken(id) {
      await call('DELETE', `/v1/me/tokens/${encodeURIComponent(id)}`)
    },
    async getData(name) {
      try {
        return await stored(await call('GET', namespace(name)))
      } catch (error) {
        if (error instanceof IamError && error.status === 404) return undefined
        throw error
      }
    },
    async putData(name, data, condition) {
      const headers: Record<string, string> = {}
      if (condition && 'ifMatch' in condition) {
        if (!condition.ifMatch.trim()) {
          throw new Error(
            'A write over a version needs the version that was read.',
          )
        }
        headers['If-Match'] = condition.ifMatch.replace(/^W\//, '')
      } else if (condition) {
        headers['If-None-Match'] = '*'
      }
      return stored(await call('PUT', namespace(name), data, headers))
    },
    async deleteData(name) {
      await call('DELETE', namespace(name))
    },
  }
}
