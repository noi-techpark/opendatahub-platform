import { PIN_VERSION, MAX_PAYLOAD_CHARS } from './kinds.ts'
import type { PinKind, PinPayloads, PinTool } from './kinds.ts'
import { encodePayload } from './payload.ts'

/**
 * The address behind a tool's "Pin to dashboard" button: `<console>/pin#v=1&tool=&kind=&payload=`.
 * The parameters are in the fragment, which the browser never sends to a server or proxy, so a
 * large payload meets no URL limit and no access log. Returns `undefined` when the payload would
 * exceed `MAX_PAYLOAD_CHARS`, so the tool can say why it offers no link. The link is not signed;
 * the console validates everything and adds nothing before the person confirms.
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
  return `${consoleUrl.replace(/\/$/, '')}/pin#${params}`
}

/**
 * The parameters of a pin link: those of its fragment, or, for a link made before they moved
 * there, those of its query.
 */
export function pinParams(link: {
  search: string
  hash: string
}): URLSearchParams {
  const fragment = new URLSearchParams(link.hash.replace(/^#/, ''))
  return fragment.has('v') ? fragment : new URLSearchParams(link.search)
}
