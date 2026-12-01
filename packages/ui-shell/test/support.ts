import { createSession } from '@opendatahub/auth'
import { sessionPlugin } from '@opendatahub/auth/vue'
import { createLocale } from '@opendatahub/i18n'
import { createI18nPlugin } from '@opendatahub/i18n/vue'
import { createIdentity } from '@opendatahub/identity'
import { identityPlugin } from '@opendatahub/identity/vue'
import { mount } from '@vue/test-utils'
import { vi } from 'vitest'
import type { Component } from 'vue'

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
  network: ReturnType<typeof vi.fn<typeof fetch>>
  /** The bodies of every `PUT /v1/me/preferences`. */
  preferences: unknown[]
  /** Makes `PUT /v1/me/preferences` answer 503 while `saves` is true. */
  failure: { saves: boolean }
  /** The addresses the session sent the browser to. */
  navigated: string[]
  signInAs(person: Person): Promise<void>
  mountShell(
    component: Component,
    props?: Record<string, unknown>,
    slots?: Record<string, () => unknown>,
  ): ReturnType<typeof mount>
}

export function harness(
  options: { languages?: string[]; tools?: unknown[] } = {},
): Harness {
  let current: Person = edda
  const people = new Map<string, Person>()
  const preferences: unknown[] = []
  const failure = { saves: false }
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
    apiOrigins: [iamUrl],
    fetch: network,
    navigate: (url) => {
      navigated.push(String(url))
    },
  })
  const identity = createIdentity({ session, config: { iamUrl } })
  const controller = createLocale({
    languages: options.languages ?? ['en'],
    document: null,
  })

  return {
    controller,
    session,
    identity,
    network,
    preferences,
    failure,
    navigated,
    async signInAs(person) {
      current = person
      people.set(jwt(person), person)
      await session.signIn('/')
      const flow = JSON.parse(sessionStorage.getItem('opendatahub-oidc-flow')!)
      await session.completeLogin(
        new URLSearchParams({ code: 'code', state: flow.state }),
      )
    },
    mountShell(component, props = {}, slots = {}) {
      return mount(component, {
        props,
        slots,
        global: {
          plugins: [
            sessionPlugin(session),
            identityPlugin(identity),
            createI18nPlugin(controller),
          ],
        },
        attachTo: document.body,
      })
    },
  }
}
