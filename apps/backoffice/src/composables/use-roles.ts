import { useAccess } from '@opendatahub/identity/vue'
import { computed } from 'vue'
import { allows, catalogRoles, type Role } from '../access/roles.ts'

/** The catalog roles of the signed-in person, from IAM's `/v1/me/access`. */
export function useRoles() {
  const access = useAccess()
  const roles = computed(() => catalogRoles(access.data.value))
  return {
    roles,
    ready: access.ready,
    can: (role: Role) => allows(roles.value, role),
    hasAny: computed(() => roles.value.length > 0),
  }
}
