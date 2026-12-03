export const signInWindow = 'opendatahub-oidc-popup'
export const signInMessage = 'opendatahub-oidc-answer'

/**
 * Where Keycloak's silent answer ends, in the hidden frame of the single sign-on check. The page
 * is written into each app's build by `silentCheckPage()` of `@opendatahub/auth/vite`.
 */
export const defaultSilentPath = '/silent-check-sso.html'
