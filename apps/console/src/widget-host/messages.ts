import type { HostMessage } from './protocol.ts'
import { noncePattern } from './protocol.ts'
import { isObject } from '../dashboard/untrusted.ts'

const source = 'opendatahub-widget-host'

/** A message of the widget host as the console accepts it; anything else is not one. */
export function hostMessageOf(data: unknown): HostMessage | undefined {
  if (!isObject(data) || data.source !== source) return undefined
  if (data.type === 'ready') return { source, type: 'ready' }
  const nonce = data.nonce
  if (typeof nonce !== 'string' || !noncePattern.test(nonce)) return undefined
  switch (data.type) {
    case 'error':
      return data.reason === 'load' || data.reason === 'undefined'
        ? { source, type: 'error', nonce, reason: data.reason }
        : undefined
    case 'open':
      return typeof data.url === 'string'
        ? { source, type: 'open', nonce, url: data.url }
        : undefined
    default:
      return undefined
  }
}

/** A link a widget asks the console to open: only a web address, never script or data. */
export function openableUrl(url: string): URL | undefined {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      ? parsed
      : undefined
  } catch {
    return undefined
  }
}

/** The address of the host page for the console at `origin`, which it accepts messages from. */
export function frameSource(hostUrl: string, origin: string): string {
  return `${hostUrl.replace(/\/+$/, '')}/?parent=${encodeURIComponent(origin)}`
}
