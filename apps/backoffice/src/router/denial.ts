import { shallowRef, type ShallowRef } from 'vue'
import type { Router } from 'vue-router'
import type { Role } from '../access/roles.ts'

/** Why the page at the current URL is not shown; the URL itself stays as it was asked for. */
export type Denial =
  | { reason: 'none' }
  | { reason: 'unavailable' }
  | { reason: 'role'; role: Role }

const denials = new WeakMap<Router, ShallowRef<Denial | null>>()

/** The denial of the page a router shows, null when the person may open it. */
export function denialOf(router: Router): ShallowRef<Denial | null> {
  let held = denials.get(router)
  if (!held) {
    held = shallowRef(null)
    denials.set(router, held)
  }
  return held
}
