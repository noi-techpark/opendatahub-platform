import type { HostMessage } from './protocol.ts'

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** A message of the widget host as the console accepts it; anything else is not one. */
export function hostMessageOf(data: unknown): HostMessage | undefined {
  if (!isObject(data) || data.source !== 'opendatahub-widget-host') {
    return undefined
  }
  const source = 'opendatahub-widget-host'
  switch (data.type) {
    case 'ready':
    case 'mounted':
      return { source, type: data.type }
    case 'error':
      return data.reason === 'load' || data.reason === 'undefined'
        ? { source, type: 'error', reason: data.reason }
        : undefined
    case 'size':
      return typeof data.height === 'number' &&
        Number.isFinite(data.height) &&
        data.height >= 0
        ? { source, type: 'size', height: Math.min(data.height, 10_000) }
        : undefined
    case 'open':
      return typeof data.url === 'string'
        ? { source, type: 'open', url: data.url }
        : undefined
    default:
      return undefined
  }
}

/** A link a widget asks the console to open: only a web address, never script or data. */
export function openableUrl(url: string): string | undefined {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      ? parsed.href
      : undefined
  } catch {
    return undefined
  }
}

/** The address of the host page for the console at `origin`, which it accepts messages from. */
export function frameSource(hostUrl: string, origin: string): string {
  return `${hostUrl.replace(/\/+$/, '')}/?parent=${encodeURIComponent(origin)}`
}
