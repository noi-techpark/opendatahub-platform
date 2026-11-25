import type { Role } from '../src/access/roles.ts'

let held: Role[] = ['catalog-editor', 'pipeline-author']

/** The catalog roles of the person a test is signed in as; what the mock server's token carries. */
export function holdRoles(roles: Role[]) {
  held = roles
}

export function heldRoles(): Role[] {
  return held
}
