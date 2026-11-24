import type { Health, PublicProbe } from './types.ts'

export interface Reachability {
  health: Health
  latencyMs?: number
  checkedAt?: string
  /** The HTTP status, or the transport error when there was no answer. */
  cause?: { statusCode: number } | { error: string }
  unreachableSince?: string
}

/** What the public page says of a distribution's source: the latest probe and, while it is down, since when. */
export function reachability(
  health: Health,
  probe: PublicProbe | undefined,
  unreachableSince?: string,
): Reachability {
  if (health === 'unknown' || !probe) return { health: 'unknown' }
  const base = { health, latencyMs: probe.latencyMs, checkedAt: probe.at }
  if (health === 'reachable') return base
  return {
    ...base,
    cause:
      probe.statusCode === undefined
        ? { error: probe.error ?? '' }
        : { statusCode: probe.statusCode },
    ...(unreachableSince ? { unreachableSince } : {}),
  }
}

/** Whole units since a time, for "checked 5 min ago". */
export function elapsed(value: string, now = Date.now()) {
  const seconds = Math.max(0, (now - Date.parse(value)) / 1000)
  if (Number.isNaN(seconds)) return undefined
  if (seconds < 60) return { unit: 'now', amount: 0 } as const
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return { unit: 'minutes', amount: minutes } as const
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return { unit: 'hours', amount: hours } as const
  return { unit: 'days', amount: Math.floor(hours / 24) } as const
}
