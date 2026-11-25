import type { MessageKey } from '@opendatahub/i18n'
import type { Role } from '../access/roles.ts'

declare module 'vue-router' {
  interface RouteMeta {
    /** The page title, a message key; the document title adds the app name. */
    titleKey?: MessageKey
    requiresSignIn?: boolean
    /** The role the page needs; a person without it is sent to the explanation page. */
    role?: Role
    /**
     * The callback page completes a sign-in once; a frame that changes when the session appears
     * would mount it twice, so it keeps the site frame.
     */
    frame?: 'site'
  }
}
