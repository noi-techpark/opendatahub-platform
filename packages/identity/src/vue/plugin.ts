import { inject, type InjectionKey, type Plugin } from 'vue'
import type { Identity } from '../core/index.ts'

const identityKey: InjectionKey<Identity> = Symbol('opendatahub-identity')

/** `app.use(identityPlugin(identity))`, after the session plugin of `@opendatahub/auth/vue`. */
export function identityPlugin(identity: Identity): Plugin {
  return {
    install(app) {
      app.provide(identityKey, identity)
    },
  }
}

export function useIdentity(): Identity {
  const identity = inject(identityKey, null)
  if (!identity) {
    throw new Error(
      'No identity: install it with app.use(identityPlugin(createIdentity(...))).',
    )
  }
  return identity
}
