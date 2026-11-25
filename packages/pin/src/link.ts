import { PIN_VERSION, MAX_PAYLOAD_CHARS } from './kinds.ts'
import type { PinKind, PinPayloads, PinTool } from './kinds.ts'
import { encodePayload } from './payload.ts'

/**
 * The address behind a tool's "Pin to dashboard" button: `<console>/pin?v=1&tool=&kind=&payload=`.
 * Returns `undefined` when the payload would exceed the link limit, so the tool can offer a
 * smaller pin (fewer stations, columns or datasets) instead of a link the console would refuse.
 * The link is not signed; the console validates everything and adds nothing before the person
 * confirms.
 */
export function pinLink<T extends PinTool, K extends PinKind<T>>(
  consoleUrl: string,
  tool: T,
  kind: K,
  payload: PinPayloads[T][K],
): string | undefined {
  const encoded = encodePayload(payload)
  if (encoded.length > MAX_PAYLOAD_CHARS) return undefined
  const params = new URLSearchParams({
    v: PIN_VERSION,
    tool,
    kind,
    payload: encoded,
  })
  return `${consoleUrl.replace(/\/$/, '')}/pin?${params}`
}
