import type { ApiAccess, ApiToken, Grants } from '@opendatahub/api'

/** IAM's stand-in for every role the person holds on an API, the ones given later included. */
export const allRoles = '*'

export type ScopeMode = 'none' | 'all' | 'some'

export interface ScopeChoice {
  mode: ScopeMode
  roles: string[]
}

/** The roles a person may pick on an API; inherited ones ride on every token and are not choices. */
export function selectableRoles(access: ApiAccess | undefined): string[] {
  return (access?.roles ?? [])
    .filter((role) => !role.inherited)
    .map((role) => role.name)
}

export function inheritedRoles(access: ApiAccess | undefined): string[] {
  return (access?.roles ?? [])
    .filter((role) => role.inherited)
    .map((role) => role.name)
}

/** The grants of a token request; an API left on `none`, or with no role picked, is left out. */
export function buildGrants(choices: Record<string, ScopeChoice>): Grants {
  const grants: Grants = {}
  for (const [clientId, choice] of Object.entries(choices)) {
    if (choice.mode === 'all') grants[clientId] = [allRoles]
    if (choice.mode === 'some' && choice.roles.length > 0) {
      grants[clientId] = choice.roles
    }
  }
  return grants
}

/** The APIs in `mode: some` with nothing picked, which the form refuses before it asks IAM. */
export function emptySelections(
  choices: Record<string, ScopeChoice>,
): string[] {
  return Object.entries(choices)
    .filter(([, choice]) => choice.mode === 'some' && choice.roles.length === 0)
    .map(([clientId]) => clientId)
}

export interface TokenAccessLine {
  clientId: string
  label: string
  roles: string[]
  followsAll: boolean
}

/** What a token carries now, by API, in the order IAM lists the APIs. */
export function accessLines(
  token: Pick<ApiToken, 'grants' | 'effective'>,
  apis: { clientId: string; label: string }[],
): TokenAccessLine[] {
  return apis
    .filter((api) => (token.effective[api.clientId] ?? []).length > 0)
    .map((api) => ({
      clientId: api.clientId,
      label: api.label,
      roles: token.effective[api.clientId]!,
      followsAll: (token.grants[api.clientId] ?? []).includes(allRoles),
    }))
}

const day = 24 * 60 * 60 * 1000
const soonDays = 14

export type ExpiryState = 'never' | 'expired' | 'soon' | 'later'

/** Whether a token has no expiry, has expired, ends within two weeks, or is well within its term. */
export function expiryState(
  token: Pick<ApiToken, 'expiresAt' | 'expired'>,
  now: Date,
): ExpiryState {
  if (token.expired) return 'expired'
  if (!token.expiresAt) return 'never'
  const left = new Date(token.expiresAt).getTime() - now.getTime()
  return left <= soonDays * day ? 'soon' : 'later'
}
