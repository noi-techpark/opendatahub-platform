import type {
  ApiAccess,
  App,
  ApiClient,
  ApiToken,
  IamClient,
  Me,
} from '@opendatahub/api'
import type { AppConfig } from '@opendatahub/config'
import type { Session } from '@opendatahub/auth'
import {
  createAuthFetch,
  createState,
  scopeOf,
  type BearerScope,
  type State,
} from '@opendatahub/auth'
import { sessionPlugin } from '@opendatahub/auth/vue'
import { createLocale, type LocaleController } from '@opendatahub/i18n'
import { createI18nPlugin } from '@opendatahub/i18n/vue'
import { createResource, type Identity } from '@opendatahub/identity'
import { identityPlugin } from '@opendatahub/identity/vue'
import { vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { urlQuery } from 'opendatahub-vue-design/url-state'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import type { Component } from 'vue'
import { appContextPlugin } from '../src/context.ts'

export const tool: App = {
  id: 'opendatahub-catalog',
  label: 'Catalog backoffice',
  url: 'https://backoffice.example/catalog',
  icon: null,
  description: { en: 'Edit the catalog.', it: 'Modifica il catalogo.' },
  open: false,
}

export const config = {
  environment: 'prod',
  badge: null,
  robots: 'index',
  catalogApiUrl: 'https://catalog.example',
  iamUrl: 'https://account.example',
  keycloak: {
    url: 'https://auth.example/auth',
    realm: 'noi',
    clientId: 'opendatahub-console',
    issuer: 'https://auth.example/auth/realms/noi',
  },
  appUrls: {
    discovery: 'https://discovery.example',
    console: 'https://console.example',
    backoffice: 'https://backoffice.example',
    website: 'https://website.example',
  },
  docsUrl: 'https://docs.example',
  helpEmail: 'help@example.org',
  ssoTimeoutMs: 4_000,
  databrowserUrl: 'https://databrowser.example',
  analyticsUrl: 'https://analytics.example',
  timeseriesApiUrl: 'https://timeseries.example',
} as const satisfies AppConfig

export const catalogAccess: ApiAccess = {
  clientId: 'opendatahub-catalog',
  label: 'Catalog',
  roles: [
    { name: 'catalog-editor', inherited: false },
    { name: 'catalog-basic', inherited: true },
  ],
}

export const apis: ApiClient[] = [
  { clientId: 'opendatahub-catalog', label: 'Catalog' },
  { clientId: 'odh-api-core', label: 'Content API' },
]

export function token(overrides: Partial<ApiToken> = {}): ApiToken {
  return {
    id: 't1',
    name: 'ci',
    grants: { 'opendatahub-catalog': ['catalog-editor'] },
    effective: { 'opendatahub-catalog': ['catalog-editor', 'catalog-basic'] },
    createdAt: '2026-11-01T10:00:00Z',
    expiresAt: null,
    lastUsedAt: null,
    expired: false,
    ...overrides,
  }
}

export function fakeIam(overrides: Partial<IamClient> = {}): IamClient {
  return {
    me: vi.fn(async () => person()),
    changeName: vi.fn(async (change) => person(change)),
    accountCapabilities: vi.fn(async () => ({
      canChangeName: true,
      canChangeEmail: true,
      canChangePassword: true,
    })),
    changePassword: vi.fn(async () => ({ otherSessionsEnded: true })),
    changeEmail: vi.fn(async () => undefined),
    confirmEmail: vi.fn(async () => person()),
    putPreferences: vi.fn(async (preferences) => preferences),
    apps: vi.fn(async () => []),
    access: vi.fn(async () => []),
    apis: vi.fn(async () => apis),
    listTokens: vi.fn(async () => []),
    createToken: vi.fn(async () => ({
      token: token(),
      secret: 'odh_pat_s3cret',
    })),
    revokeToken: vi.fn(async () => undefined),
    getData: vi.fn(async () => undefined),
    putData: vi.fn(async (_namespace, data) => ({ data, version: '"2"' })),
    deleteData: vi.fn(async () => undefined),
    ...overrides,
  }
}

export function person(overrides: Partial<Me> = {}): Me {
  return {
    id: 'user-1',
    username: 'editor',
    firstName: 'Edda',
    lastName: 'Editor',
    name: 'Edda Editor',
    email: 'edda@example.org',
    emailVerified: true,
    locale: null,
    ...overrides,
  }
}

export interface PluginOptions {
  signedIn: boolean
  tools?: (typeof tool)[]
  access?: ApiAccess[]
  me?: Me
  iam?: IamClient
  controller?: LocaleController
  /** Where the router starts, for a page that reads its query. */
  location?: string
  /** The runtime configuration, for a test of a setting; `config` otherwise. */
  config?: AppConfig
  /** The person's access token, which a test may change as a renewal would. */
  accessToken?: State<string>
  /** What the session sends its requests to. */
  network?: typeof fetch
  /** The session's sign-in, for a test of where it returns to. */
  signIn?: Session['signIn']
}

/** The plugins an app needs, over a session and an identity that answer without a network. */
export function appPlugins(options: PluginOptions, page?: Component) {
  const accessToken = options.accessToken ?? createState('')
  const network = options.network ?? fetch
  const appConfig = options.config ?? config
  const apiOrigins = [appConfig.catalogApiUrl, appConfig.iamUrl].map(
    (url) => new URL(url).origin,
  )
  // The bearer handling is the session's own; renewal is the session package's to test.
  const fetchWithBearerFor = (scopes: BearerScope[]) =>
    createAuthFetch({
      fetch: network,
      accessToken: accessToken.get,
      epoch: () => 0,
      unauthorized: async () => false,
      settled: async () => {},
      scopes,
      redirect: 'error',
    })
  const session = {
    signedIn: createState(options.signedIn),
    status: createState(options.signedIn ? 'signed-in' : 'signed-out'),
    user: createState(options.signedIn ? 'editor' : ''),
    subject: createState(options.signedIn ? 'user-1' : ''),
    accessToken,
    signInNeeded: createState(false),
    recovered: createState(0),
    notice: createState(null),
    hint: () => null,
    onLapse: () => () => undefined,
    signInPending: () => false,
    signIn: options.signIn ?? vi.fn(),
    fetch: fetchWithBearerFor(
      apiOrigins.map((origin) => ({ origin, path: '/' })),
    ),
    fetchFor: vi.fn((apiUrl: string) => {
      const scope = scopeOf(apiUrl)
      if (!apiOrigins.includes(scope.origin))
        throw new Error(`${apiUrl} is not an API of this session`)
      return fetchWithBearerFor([scope])
    }),
  } as unknown as Session
  const identity = {
    cachedName: createState(''),
    me: createResource(async () => options.me ?? person()),
    apps: createResource(async () => options.tools ?? []),
    access: createResource(async () => options.access ?? []),
  } as unknown as Identity
  const controller =
    options.controller ?? createLocale({ languages: ['en'], document: null })
  const router = page
    ? createRouter({
        history: createMemoryHistory(),
        ...urlQuery,
        routes: [{ path: '/:path(.*)*', component: page }],
      })
    : undefined
  return [
    ...(router ? [router] : []),
    sessionPlugin(session),
    identityPlugin(identity),
    createI18nPlugin(controller),
    appContextPlugin({
      config: appConfig,
      iam: options.iam ?? fakeIam(),
    }),
  ]
}

/** Mounts a page as the router would, so route guards and the route's query are real. */
export async function mountPage(page: Component, options: PluginOptions) {
  const plugins = appPlugins(options, page)
  const router = plugins[0] as ReturnType<typeof createRouter>
  await router.push(options.location ?? '/')
  return mount(RouterView, { global: { plugins }, attachTo: document.body })
}
