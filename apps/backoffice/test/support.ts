import type { AppConfig } from '@opendatahub/config'
import type { Session } from '@opendatahub/auth'
import { createState } from '@opendatahub/auth'
import { sessionPlugin } from '@opendatahub/auth/vue'
import { createResource, type Identity } from '@opendatahub/identity'
import { identityPlugin } from '@opendatahub/identity/vue'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import type { Role } from '../src/access/roles.ts'
import App from '../src/App.vue'
import { createAppRouter } from '../src/router/index.ts'
import { followSession } from '../src/session-queries.ts'
import { holdRoles } from './roles.ts'

export const config = {
  environment: 'prod',
  badge: null,
  robots: 'index',
  catalogApiUrl: 'https://catalog.example',
  iamUrl: 'https://account.example',
  keycloak: {
    url: 'https://auth.example/auth',
    realm: 'noi',
    clientId: 'opendatahub-backoffice',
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
} as const satisfies AppConfig

export interface Stubs {
  signedIn?: boolean
  /** The roles of the `opendatahub-catalog` client; any other client is not stubbed. */
  roles?: string[]
  /** Makes the access request fail, as IAM being down would. */
  accessFails?: boolean
}

export function stubs(options: Stubs = {}) {
  const signedIn = options.signedIn ?? true
  const roles = options.roles ?? ['catalog-editor', 'pipeline-author']
  const session = {
    signedIn: createState(signedIn),
    status: createState(signedIn ? 'signed-in' : 'signed-out'),
    user: createState(signedIn ? 'editor' : ''),
    subject: createState(signedIn ? 'user-1' : ''),
    accessToken: createState(''),
    signInNeeded: createState(false),
    recovered: createState(0),
    notice: createState(null),
    hint: () => null,
    onLapse: () => () => undefined,
    signInPending: () => false,
    onEnd: () => () => undefined,
    fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
  } as unknown as Session
  const identity = {
    cachedName: createState(''),
    me: createResource(async () => ({
      id: 'user-1',
      username: 'editor',
      name: 'Edda Editor',
      email: '',
      locale: null,
    })),
    apps: createResource(async () => []),
    access: createResource(async () => {
      if (options.accessFails) throw new Error('IAM is down')
      return [
        {
          clientId: 'opendatahub-catalog',
          label: 'Catalog',
          roles: roles.map((name) => ({ name, inherited: false })),
        },
      ]
    }),
  } as unknown as Identity
  return { session, identity }
}

/** Mounts the whole app at a path, over a session and identity that answer without a network. */
export async function mountApp(
  path: string,
  options: Stubs & { reload?: (path: string) => void } = {},
) {
  holdRoles((options.roles ?? ['catalog-editor', 'pipeline-author']) as Role[])
  const { session, identity } = stubs(options)
  const router = createAppRouter(
    session,
    identity,
    createMemoryHistory(),
    options.reload,
  )
  const queryClient = new QueryClient({
    defaultOptions: { queries: { gcTime: 0, retry: false } },
  })
  followSession(session, queryClient)
  await router.push(path)
  const wrapper = mount(App, {
    props: { config },
    attachTo: document.body,
    global: {
      plugins: [
        sessionPlugin(session),
        identityPlugin(identity),
        [VueQueryPlugin, { queryClient }],
        router,
      ],
    },
  })
  await settle()
  return {
    wrapper,
    router,
    queryClient,
    session,
    cleanup() {
      wrapper.unmount()
      queryClient.clear()
    },
  }
}

export async function settle(times = 6) {
  for (let index = 0; index < times; index++) {
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

/** Waits for a URL write that replaces the entry after typing, which the view debounces. */
export function afterDebounce() {
  return new Promise((resolve) => setTimeout(resolve, 300))
}
