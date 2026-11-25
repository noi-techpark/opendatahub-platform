import type { ApiAccess } from '@opendatahub/api'
import type { Holder } from './types.ts'

/** The roles a person holds as `<client id>:<role>`, the form a widget's `requiredRole` uses. */
export function holderOf(access: ApiAccess[]): Holder {
  return {
    roles: new Set(
      access.flatMap((api) =>
        api.roles.map((role) => `${api.clientId}:${role.name}`),
      ),
    ),
  }
}
