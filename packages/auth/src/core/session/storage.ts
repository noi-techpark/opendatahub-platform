import { AuthError } from '../errors.ts'
export interface Flow {
  state: string
  verifier: string
  next: string
  silent?: boolean
}

const flowKey = 'opendatahub-oidc-flow'
// A marker only: tokens stay in memory, so a reload finds nothing to resume from but the
// knowledge that Keycloak's own session may be alive.
const resumeKey = 'opendatahub-oidc-session'

export function remember(on: boolean): void {
  try {
    if (on) sessionStorage.setItem(resumeKey, '1')
    else sessionStorage.removeItem(resumeKey)
  } catch {
    // Without storage a reload cannot resume; the person signs in again.
  }
}

export function remembered(): boolean {
  try {
    return sessionStorage.getItem(resumeKey) === '1'
  } catch {
    return false
  }
}

export function storeFlow(flow: Flow): void {
  try {
    sessionStorage.setItem(flowKey, JSON.stringify(flow))
  } catch {
    throw new AuthError('storage-blocked')
  }
}

export function peekFlow(): Flow | null {
  try {
    const raw = sessionStorage.getItem(flowKey)
    if (!raw) return null
    const flow = JSON.parse(raw) as Partial<Flow>
    const valid =
      typeof flow.state === 'string' &&
      typeof flow.verifier === 'string' &&
      typeof flow.next === 'string'
    return valid ? (flow as Flow) : null
  } catch {
    return null
  }
}

export function dropFlow(): void {
  try {
    sessionStorage.removeItem(flowKey)
  } catch {
    // Nothing stored, nothing to drop.
  }
}
