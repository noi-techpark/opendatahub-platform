import { hasRole, rolesOf } from '../core/index.ts'
import { useIdentity } from './plugin.ts'
import { useResource } from './use-resource.ts'

/** Who the signed-in user is: `GET {iamUrl}/v1/me`, read once they are signed in. */
export function useMe() {
  return useResource(useIdentity().me)
}

/** The tools the user may open, for the sidebar: `GET {iamUrl}/v1/me/apps`. */
export function useApps() {
  return useResource(useIdentity().apps)
}

/**
 * The roles the user holds per API client, from `GET {iamUrl}/v1/me/access`. `hasRole` is
 * reactive.
 */
export function useAccess() {
  const refs = useResource(useIdentity().access)
  return {
    ...refs,
    hasRole: (clientId: string, role: string) =>
      hasRole(refs.data.value, clientId, role),
    rolesOf: (clientId: string) => rolesOf(refs.data.value, clientId),
  }
}
