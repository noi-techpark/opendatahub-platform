import { AuthError } from '../errors.ts'

/** The authorization code of Keycloak's answer; an error answer or one without a code throws. */
export function codeOf(query: URLSearchParams): string {
  const failure = query.get('error_description') || query.get('error')
  if (failure) throw new AuthError('refused', failure)
  const code = query.get('code')
  if (!code) throw new AuthError('answer-mismatch')
  return code
}
