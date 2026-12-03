import type { OidcConfig } from '../pkce/index.ts'
import type { SessionStore } from './store.ts'

export interface SessionContext {
  oidc: OidcConfig
  store: SessionStore
  send: typeof fetch
  navigate: (url: string) => void
  callbackPath: string
  silentPath: string
  signedOutPath: string
  redirectUri: () => string
  authorizeParams: () => Record<string, string>
}
