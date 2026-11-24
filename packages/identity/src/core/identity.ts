import { createIamClient, type IamClient } from '@opendatahub/api'
import type { Session } from '@opendatahub/auth'
import type { AppConfig } from '@opendatahub/config'
import { createResource } from './resource.ts'
import { hasRole, rolesOf } from './roles.ts'
import { isWebUrl } from './web-url.ts'

export interface IdentityOptions {
  session: Pick<Session, 'subject' | 'fetch' | 'onEnd'>
  config: Pick<AppConfig, 'iamUrl'>
  /** A test seam; the IAM client sending through the session's fetch by default. */
  iam?: Pick<IamClient, 'me' | 'apps' | 'access'>
}

/**
 * What IAM says about the signed-in user: who they are (`me`), the tools they may open (`apps`)
 * and their roles per API client (`access`). Each is read when first asked for.
 */
export function createIdentity({ session, config, iam }: IdentityOptions) {
  const client = iam ?? createIamClient(config, { fetch: session.fetch })
  const me = createResource(() => client.me())
  // A tool is a link the person follows; only web links are kept, never `javascript:` or `data:`.
  const apps = createResource(async () =>
    (await client.apps()).filter((tool) => isWebUrl(tool.url)),
  )
  const access = createResource(() => client.access())
  const resources = [me, apps, access]

  // The session ending drops what was read at once, even while the old user is still the subject;
  // sign-out forgets that it was asked for, another user signing in reads again if it was.
  const unsubscribeEnd = session.onEnd(() =>
    resources.forEach((resource) => resource.invalidate()),
  )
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
