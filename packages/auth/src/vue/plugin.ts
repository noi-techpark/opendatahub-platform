import { inject, type InjectionKey, type Plugin } from 'vue'
import type { Session } from '../core/index.ts'

const sessionKey: InjectionKey<Session> = Symbol('opendatahub-session')

/** `app.use(sessionPlugin(session))` makes the composables of this folder work in every component. */
export function sessionPlugin(session: Session): Plugin {
  return {
    install(app) {
      app.provide(sessionKey, session)
    },
  }
}

export function useSession(): Session {
  const session = inject(sessionKey, null)
  if (!session) {
    throw new Error(
      'No session: install it with app.use(sessionPlugin(createSession(...))).',
    )
  }
  return session
}
