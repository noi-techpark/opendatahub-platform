import { createSession } from '@opendatahub/auth'
import { sessionPlugin } from '@opendatahub/auth/vue'
import {
  browserLocaleStorage,
  createLocale,
  type LanguageCookie,
} from '@opendatahub/i18n'
import { createI18nPlugin } from '@opendatahub/i18n/vue'
import { createIdentity } from '@opendatahub/identity'
import { identityPlugin } from '@opendatahub/identity/vue'
import { mount } from '@vue/test-utils'
import { vi } from 'vitest'
import type { Component, Plugin } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { iamWaitKey } from '../src/shell/iam-wait.ts'

export const iamUrl = 'https://account.example'
export const consoleUrl = 'https://console.example'
export const helpEmail = 'help@example.org'
export const appUrls = {
  discovery: 'https://discovery.example',
  console: consoleUrl,
  backoffice: 'https://backoffice.example',
  website: 'https://website.example',
}

export interface Person {
  subject: string
  username: string
  name: string
  locale: string | null
}

export const edda: Person = {
  subject: 'user-edda',
  username: 'editor',
  name: 'Edda Editor',
  locale: null,
}

export const anna: Person = {
  subject: 'user-anna',
  username: 'anna',
  name: 'Anna Author',
  locale: 'de',
}

export const catalogTool = {
  id: 'opendatahub-catalog',
  label: 'Catalog backoffice',
  url: 'https://backoffice.example/catalog',
  icon: null,
  description: {},
  open: false,
}

function jwt(person: Person): string {
  const encode = (value: unknown) =>
    btoa(JSON.stringify(value)).replaceAll('=', '')
  return `${encode({ alg: 'none' })}.${encode({
    sub: person.subject,
    preferred_username: person.username,
  })}.sig`
}

export interface Harness {
  controller: ReturnType<typeof createLocale>
  session: ReturnType<typeof createSession>
  identity: ReturnType<typeof createIdentity>
  /** Takes any address, so a page that navigates can be seen to have done so. */
  router: ReturnType<typeof createRouter>
  network: ReturnType<typeof vi.fn<typeof fetch>>
  /** The bodies of every `PUT /v1/me/preferences`. */
  preferences: unknown[]
  /** Makes `PUT /v1/me/preferences` answer 503 while `saves` is true. */
  failure: { saves: boolean; me: boolean }
  /** The addresses the session sent the browser to. */
  navigated: string[]
  /** Makes the token endpoint answer for `person`, whose sign-in a test then completes itself. */
  answerFor(person: Person): void
  signInAs(person: Person): Promise<void>
  mountShell(
    component: Component,
    props?: Record<string, unknown>,
    slots?: Record<string, () => unknown>,
    plugins?: Plugin[],
  ): ReturnType<typeof mount>
}

export function harness(
  options: {
    languages?: string[]
    tools?: unknown[]
    /** The nonce of a cookie that says a session is probably alive: the page starts `checking`. */
    hint?: string
    /** The language cookie the locale starts from, as the shared one does. */
    languageCookie?: LanguageCookie
  } = {},
): Harness {
  let current: Person = edda
  const people = new Map<string, Person>()
  const preferences: unknown[] = []
  const failure = { saves: false, me: false }
  const navigated: string[] = []
  const network = vi.fn<typeof fetch>(async (input, init) => {
    const request = input instanceof Request ? input : undefined
    const url = new URL(request?.url ?? String(input))
    const method = request?.method ?? init?.method ?? 'GET'
    if (url.pathname === '/v1/me/preferences' && method === 'PUT') {
      if (failure.saves) return new Response(null, { status: 503 })
      const saved = await (request ?? new Request(url, init)).json()
      preferences.push(saved)
      return Response.json(saved)
    }
    if (url.pathname === '/v1/me') {
      if (failure.me) return new Response(null, { status: 503 })
      const person = people.get(
        request?.headers.get('Authorization')?.replace('Bearer ', '') ?? '',
      )
      return Response.json({
        id: person?.subject ?? '',
        username: person?.username ?? '',
        name: person?.name ?? '',
        email: '',
        locale: person?.locale ?? null,
      })
    }
    if (url.pathname === '/v1/me/apps') {
      return Response.json(options.tools ?? [catalogTool])
    }
    return Response.json({
      access_token: jwt(current),
      expires_in: 300,
      id_token: 'id',
    })
  })
  const session = createSession({
    issuer: 'https://auth.example/auth/realms/noi',
    clientId: 'opendatahub-console',
    ssoTimeout: 4_000,
    hint: memoryHint(options.hint ?? null),
    apiOrigins: [iamUrl],
    fetch: network,
    navigate: (url) => {
      navigated.push(String(url))
    },
  })
  const identity = createIdentity({ session, config: { iamUrl } })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:path(.*)*', component: { render: () => null } }],
  })
  const controller = createLocale({
    languages: options.languages ?? ['en'],
    document: null,
    ...(options.languageCookie
      ? { storage: browserLocaleStorage(undefined, options.languageCookie) }
      : {}),
  })

  return {
    controller,
    session,
    identity,
    router,
    network,
    preferences,
    failure,
    navigated,
    answerFor(person) {
      current = person
      people.set(jwt(person), person)
    },
    async signInAs(person) {
      this.answerFor(person)
      await session.signIn('/')
      const flow = JSON.parse(sessionStorage.getItem('opendatahub-oidc-flow')!)
      await session.completeLogin(
        new URLSearchParams({ code: 'code', state: flow.state }),
      )
    },
    mountShell(component, props = {}, slots = {}, plugins = []) {
      return mount(component, {
        props,
        slots,
        global: {
          plugins: [
            sessionPlugin(session),
            identityPlugin(identity),
            createI18nPlugin(controller),
            router,
            ...plugins,
          ],
          provide: { [iamWaitKey as symbol]: 4_000 },
        },
        attachTo: document.body,
      })
    },
  }
}

function memoryHint(initial: string | null) {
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

/** A language cookie that lives in memory. */
export function languageCookie(initial: string | null = null): LanguageCookie {
  let value = initial
  return {
    get: () => value,
    set: (next) => {
      value = next
    },
    clear: () => {
      value = null
    },
  }
}
