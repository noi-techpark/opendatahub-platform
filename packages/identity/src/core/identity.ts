import { createIamClient, type IamClient } from '@opendatahub/api'
import { createState, type Readable, type Session } from '@opendatahub/auth'
import type { AppConfig } from '@opendatahub/config'
import { createResource } from './resource.ts'
import { hasRole, rolesOf } from './roles.ts'
import { isWebUrl } from './web-url.ts'

export interface IdentityOptions {
  session: Pick<
    Session,
    | 'subject'
    | 'fetch'
    | 'onEnd'
    | 'onLapse'
    | 'status'
    | 'hint'
    | 'heldHint'
    | 'rotateHint'
  >
  config: Pick<AppConfig, 'iamUrl'>
  /** A test seam; the IAM client sending through the session's fetch by default. */
  iam?: Pick<IamClient, 'me' | 'apps' | 'access'>
  /** Where the name is remembered for the next page load of this origin; `localStorage` by default. */
  storage?: () => Storage
}

/**
 * What IAM says about the signed-in user: who they are (`me`), the tools they may open (`apps`)
 * and their roles per API client (`access`). Each is read when first asked for.
 */
export function createIdentity({
  session,
  config,
  iam,
  storage = () => window.localStorage,
}: IdentityOptions) {
  const client = iam ?? createIamClient(config, { fetch: session.fetch })
  const me = createResource(() => client.me())
  // A tool is a link the person follows; only web links are kept, never `javascript:` or `data:`.
  const apps = createResource(async () =>
    (await client.apps()).filter((tool) => isWebUrl(tool.url)),
  )
  const access = createResource(() => client.access())
  const resources = [me, apps, access]
  const remembered = rememberedName(storage)
  // What the page shows in the account corner while a hint says a session is alive and the token is
  // not here yet. Only this origin keeps it, with the nonce of the sign-in it was kept for and
  // believed only while that is the hint's: another person's sign-in has another nonce.
  const stored = remembered.read()
  const believed =
    stored !== null && stored.nonce === session.hint() ? stored : null
  const cachedName = createState(believed?.name ?? '')
  const forgetName = () => {
    remembered.clear()
    cachedName.set('')
  }
  if (believed === null) forgetName()
  session.onLapse(forgetName)
  session.status.subscribe((status) => {
    if (status !== 'signed-in' || believed === null) return
    if (believed.subject === session.subject.get()) return
    // The nonce was another person's: what this person adds goes under a nonce of their own.
    forgetName()
    session.rotateHint()
  })
  me.data.subscribe((person) => {
    const subject = session.subject.get()
    const nonce = session.hint()
    const name = person?.name || person?.username || ''
    // Another sign-in may have written the cookie since this one was adopted.
    if (subject === '' || nonce === null || nonce !== session.heldHint()) return
    if (name === '') return
    remembered.write({ subject, nonce, name })
    cachedName.set(name)
  })

  // The session ending drops what was read at once, even while the old user is still the subject;
  // sign-out forgets that it was asked for, another user signing in reads again if it was.
  const unsubscribeEnd = session.onEnd(() => {
    resources.forEach((resource) => resource.invalidate())
    forgetName()
  })
  let previous = session.subject.get()
  const unsubscribeSubject = session.subject.subscribe((subject) => {
    if (subject === '') {
      resources.forEach((resource) => resource.reset())
    } else if (previous !== '' && subject !== previous) {
      resources.forEach((resource) => void resource.reload())
    }
    previous = subject
  })

  return {
    me,
    /** The name this origin remembers for the account corner; empty when it remembers none. */
    cachedName: cachedName as Readable<string>,
    apps,
    access,
    hasRole: (clientId: string, role: string) =>
      hasRole(access.data.get(), clientId, role),
    rolesOf: (clientId: string) => rolesOf(access.data.get(), clientId),
    /** Stops following the session. */
    dispose(): void {
      unsubscribeEnd()
      unsubscribeSubject()
    },
  }
}

export type Identity = ReturnType<typeof createIdentity>

const nameKey = 'opendatahub.identity.name'

interface RememberedName {
  subject: string
  nonce: string
  name: string
}

function rememberedName(storage: () => Storage) {
  return {
    read(): RememberedName | null {
      try {
        const value: unknown = JSON.parse(storage().getItem(nameKey) ?? 'null')
        const entry = value as Partial<RememberedName> | null
        return typeof entry?.subject === 'string' &&
          typeof entry.nonce === 'string' &&
          typeof entry.name === 'string'
          ? { subject: entry.subject, nonce: entry.nonce, name: entry.name }
          : null
      } catch {
        return null
      }
    },
    write(entry: RememberedName): void {
      try {
        storage().setItem(nameKey, JSON.stringify(entry))
      } catch {
        // The name is then fetched again on the next load.
      }
    },
    clear(): void {
      try {
        storage().removeItem(nameKey)
      } catch {
        // Nothing stored, nothing to clear.
      }
    },
  }
}
