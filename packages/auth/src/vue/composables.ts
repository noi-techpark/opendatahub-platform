import { useSession } from './plugin.ts'
import { useSessionState } from './session-state.ts'

/** The current access token, empty when signed out; changes whenever it is renewed. */
export function useAccessToken() {
  return useSessionState().accessToken
}

/** Signs out through Keycloak; what the app loaded is dropped by its `session.onEnd` listeners. */
export function useSignOut(): () => void {
  const session = useSession()
  return () => session.signOut()
}
