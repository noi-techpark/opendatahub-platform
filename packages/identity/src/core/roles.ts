import type { ApiAccess } from '@opendatahub/api'

type Access = readonly ApiAccess[] | null | undefined

/** The roles the user holds in one API; `clientId` is the Keycloak client the API is registered as. */
export function rolesOf(access: Access, clientId: string): string[] {
  const api = access?.find((candidate) => candidate.clientId === clientId)
  return api?.roles.map((role) => role.name) ?? []
}

export function hasRole(
  access: Access,
  clientId: string,
  role: string,
): boolean {
  return rolesOf(access, clientId).includes(role)
}
