import type { SessionContext } from './context.ts'
import { currentPath, safePath } from './safe-path.ts'
import {
  decline,
  declined,
  dropFlow,
  peekFlow,
  rememberAnswer,
  remember,
  remembered,
} from './storage.ts'

// How long a reload waits for Keycloak to answer before the tab goes on without it.
const reachWindow = 4_000

function trimmed(path: string): string {
  return path.replace(/\/+$/, '')
}

/** Re-establishing, after a reload, the session Keycloak may still hold for this tab. */
export function createRestore(
  { oidc, store, send, callbackPath }: SessionContext,
  beginLogin: (next: string, silent?: boolean) => Promise<void>,
) {
  /** After a reload: a Keycloak session of this tab may be alive although the page holds no tokens. */
  function canResume(): boolean {
    return remembered() && store.held.get() === null
  }

  // The callback page is where a sign-in is completed; leaving it for a new one would start the
  // sign-in over for ever.
  function onCallbackPath(): boolean {
    return trimmed(window.location.pathname) === trimmed(callbackPath)
  }

  // Any HTTP answer counts: a navigation to a Keycloak that is down would strand the tab on the
  // browser's error page.
  async function reachable(): Promise<boolean> {
    const abort = new AbortController()
    const timer = setTimeout(() => abort.abort(), reachWindow)
    try {
      await send(`${oidc.issuer}/.well-known/openid-configuration`, {
        mode: 'no-cors',
        cache: 'no-store',
        signal: abort.signal,
      })
      return true
    } catch {
      return false
    } finally {
      clearTimeout(timer)
    }
  }

  /**
   * Asks Keycloak for a code without showing its login page. A Keycloak that does not answer
   * leaves the tab signed out, with a notice. Resolves true when the page is being left, and
   * false at once when a session is held or the page is the callback. A sign-in shown to the
   * person and never answered, which is what a link from Keycloak back to the app leaves behind,
   * is dropped and not repeated. The tab then stays declined, a reload included, until the person
   * asks to sign in: the page renders signed out and they choose.
   */
  async function resume(next: string = currentPath()): Promise<boolean> {
    if (store.held.get() !== null || onCallbackPath()) return false
    const shown = peekFlow()
    if (shown && !shown.silent) {
      dropFlow()
      rememberAnswer(shown.state, shown.next, 'abandoned')
      remember(false)
      decline()
      return false
    }
    if (declined()) return false
    if (!(await reachable())) {
      remember(false)
      store.notice.set({ code: 'unreachable' })
      return false
    }
    // Only a sign-in that is adopted sets the marker again, so an answer that never arrives
    // cannot send the next reload round once more.
    remember(false)
    try {
      await beginLogin(safePath(next), true)
    } catch {
      store.clear()
      return false
    }
    return true
  }

  /** Re-establishes the session of a reloaded tab; true when the page is being left for Keycloak. */
  async function restore(next: string = currentPath()): Promise<boolean> {
    return canResume() ? resume(next) : false
  }

  return { canResume, resume, restore }
}
