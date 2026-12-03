import type { Session } from '../core/index.ts'
import { readableRef } from './readable-ref.ts'
import { useSession } from './plugin.ts'

function refsOf(session: Session) {
  return {
    signedIn: readableRef(session.signedIn),
    status: readableRef(session.status),
    user: readableRef(session.user),
    subject: readableRef(session.subject),
    accessToken: readableRef(session.accessToken),
    signInNeeded: readableRef(session.signInNeeded),
    recovered: readableRef(session.recovered),
    notice: readableRef(session.notice),
  }
}

export type SessionRefs = ReturnType<typeof refsOf>

const bound = new WeakMap<Session, SessionRefs>()

/** The reactive state of the session: who is signed in, the token, a pending sign-in prompt. */
export function useSessionState(): SessionRefs {
  const session = useSession()
  let refs = bound.get(session)
  if (!refs) {
    refs = refsOf(session)
    bound.set(session, refs)
  }
  return refs
}
