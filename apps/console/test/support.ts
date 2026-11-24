import type { Session } from '@opendatahub/auth'
import { createState } from '@opendatahub/auth'
import { sessionPlugin } from '@opendatahub/auth/vue'
import { createLocale } from '@opendatahub/i18n'
import { createI18nPlugin } from '@opendatahub/i18n/vue'
import { createResource, type Identity } from '@opendatahub/identity'
import { identityPlugin } from '@opendatahub/identity/vue'

export const tool = {
  id: 'opendatahub-catalog',
  label: 'Catalog backoffice',
  url: 'https://backoffice.example/catalog',
  icon: null,
}

/** The plugins an app needs, over a session and an identity that answer without a network. */
export function appPlugins(options: {
  signedIn: boolean
  tools: (typeof tool)[]
}) {
  const session = {
    signedIn: createState(options.signedIn),
    user: createState(options.signedIn ? 'editor' : ''),
    subject: createState(options.signedIn ? 'user-1' : ''),
    accessToken: createState(''),
    signInNeeded: createState(false),
    recovered: createState(0),
    notice: createState(null),
    canResume: () => false,
    signInPending: () => false,
    fetch: fetch,
  } as unknown as Session
  const identity = {
    me: createResource(async () => ({
      id: 'user-1',
      username: 'editor',
      name: 'Edda Editor',
      email: '',
      locale: null,
    })),
    apps: createResource(async () => options.tools),
    access: createResource(async () => []),
  } as unknown as Identity
  return [
    sessionPlugin(session),
    identityPlugin(identity),
    createI18nPlugin(createLocale({ languages: ['en'], document: null })),
  ]
}
