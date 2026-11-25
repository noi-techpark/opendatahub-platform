import { HttpResponse } from 'msw'
import {
  allows,
  allRoles,
  catalogClientId,
  type Role,
} from '../../src/access/roles.ts'

function decodeClaims(token: string): Record<string, unknown> {
  const payload = token.split('.')[1] ?? ''
  const json = atob(payload.replaceAll('-', '+').replaceAll('_', '/'))
  return JSON.parse(json) as Record<string, unknown>
}

function rolesFromClaims(claims: Record<string, unknown>): Role[] {
  const access = claims.resource_access as
    Record<string, { roles?: string[] }> | undefined
  const names = access?.[catalogClientId]?.roles ?? []
  return allRoles.filter((role) => names.includes(role))
}

export function problem(status: number, title: string, detail: string) {
  return HttpResponse.json(
    {
      type: `https://opendatahub.com/problems/${title.toLowerCase().replaceAll(' ', '-')}`,
      title,
      status,
      detail,
    },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

// A problem whose type names its kind, such as run-active or paused, with optional extension members.
export function typedProblem(
  status: number,
  kind: string,
  detail: string,
  extra: Record<string, unknown> = {},
) {
  return HttpResponse.json(
    {
      type: `https://opendatahub.com/problems/${kind}`,
      title: 'Conflict',
      status,
      detail,
      ...extra,
    },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

// A JWT carries its roles; any other bearer is a static human token holding every role.
export function rolesOf(request: Request): Role[] | undefined {
  const match = /^Bearer (\S+)/.exec(request.headers.get('Authorization') ?? '')
  if (!match) return undefined
  const token = match[1]!
  return token.split('.').length === 3
    ? rolesFromClaims(decodeClaims(token))
    : [...allRoles]
}

export function guard(request: Request, needed: Role) {
  const roles = rolesOf(request)
  if (!roles) return problem(401, 'Unauthorized', 'missing bearer token')
  if (!allows(roles, needed))
    return problem(403, 'Forbidden', `this needs the role ${needed}`)
  return undefined
}

// Whether the caller holds the role, for answers that differ by role instead of being refused.
export function holds(request: Request, role: Role) {
  const roles = rolesOf(request)
  return roles !== undefined && allows(roles, role)
}

// The writer of a request: the user of a JWT, else the local static token's human.
export function actorOf(request: Request) {
  const match = /^Bearer (\S+)/.exec(request.headers.get('Authorization') ?? '')
  const token = match?.[1] ?? ''
  if (token.split('.').length !== 3) return 'alice'
  return String(decodeClaims(token).preferred_username ?? 'alice')
}

export function paged<T>(items: T[], cursor: string | null, limit: number) {
  const start = cursor ? Number(atob(cursor)) : 0
  const slice = items.slice(start, start + limit)
  const next = start + limit
  return {
    items: slice,
    ...(next < items.length ? { nextCursor: btoa(String(next)) } : {}),
  }
}
