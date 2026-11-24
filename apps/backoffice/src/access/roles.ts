import type { ApiAccess } from '@opendatahub/identity'
import { rolesOf } from '@opendatahub/identity'

/** The Keycloak client the catalog APIs are registered as; the roles below live in it. */
export const catalogClientId = 'opendatahub-catalog'

export const engineRoles = [
  'pipeline-viewer',
  'pipeline-operator',
  'pipeline-author',
] as const

export type EngineRole = (typeof engineRoles)[number]

/** Alone it opens metadata-api writes and admin reads; it is not part of the engine ladder. */
export const catalogEditor = 'catalog-editor'

export type Role = EngineRole | typeof catalogEditor

export const allRoles: readonly Role[] = [...engineRoles, catalogEditor]

/** The engine roles are cumulative: author includes operator, which includes viewer. */
export function allows(held: readonly string[], needed: Role): boolean {
  if (needed === catalogEditor) return held.includes(needed)
  const rank = (role: string) => engineRoles.indexOf(role as EngineRole)
  return held.some((role) => rank(role) >= rank(needed))
}

/** The catalog roles a person holds, from IAM's per-client access list. */
export function catalogRoles(
  access: readonly ApiAccess[] | null | undefined,
): Role[] {
  const names = rolesOf(access, catalogClientId)
  return allRoles.filter((role) => names.includes(role))
}
