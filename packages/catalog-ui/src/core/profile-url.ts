/**
 * Whether a profile URL is one the catalog accepts: the checks of its `schemeURL` and `validURI`,
 * which read the value with Go's `url.Parse`. The value is taken as written, never trimmed: any
 * whitespace or control character refuses it, as does a malformed percent escape or port. An
 * `https` URL needs a host, a `mailto` one an address.
 */
export function isProfileUrl(value: string, schemes: readonly string[]) {
  if (/\s/u.test(value) || [...value].some(isControl)) return false
  const parsed = parseAbsolute(value)
  if (!parsed || !schemes.includes(parsed.scheme)) return false
  if (parsed.scheme === 'mailto') return parsed.opaque !== ''
  return parsed.host !== undefined && parsed.host !== ''
}

const isControl = (character: string) => {
  const code = character.charCodeAt(0)
  return code < 0x20 || code === 0x7f
}

interface AbsoluteUrl {
  scheme: string
  /** Host and port as Go keeps them, for a URL with an authority. */
  host?: string
  /** What follows `scheme:` when it does not start with `/`. */
  opaque?: string
}

function parseAbsolute(value: string): AbsoluteUrl | undefined {
  const scheme = /^([A-Za-z][A-Za-z0-9+.-]*):/.exec(value)
  if (!scheme) return undefined
  const [withoutFragment, fragment = ''] = splitOnce(value, '#')
  if (!validEscapes(fragment)) return undefined
  const [beforeQuery] = splitOnce(withoutFragment, '?')
  const rest = beforeQuery.slice(scheme[0].length)
  const name = scheme[1]!.toLowerCase()
  if (!rest.startsWith('/')) return { scheme: name, opaque: rest }
  if (!rest.startsWith('//')) {
    return validEscapes(rest) ? { scheme: name } : undefined
  }
  const end = rest.indexOf('/', 2)
  const authority = end < 0 ? rest.slice(2) : rest.slice(2, end)
  const path = end < 0 ? '' : rest.slice(end)
  const host = authority.slice(authority.lastIndexOf('@') + 1)
  if (!validHost(host) || !validEscapes(path)) return undefined
  return { scheme: name, host }
}

function splitOnce(value: string, separator: string): [string, string?] {
  const at = value.indexOf(separator)
  return at < 0 ? [value] : [value.slice(0, at), value.slice(at + 1)]
}

const hex = /^[0-9A-Fa-f]{2}$/

function validEscapes(part: string) {
  return part
    .split('%')
    .slice(1)
    .every((chunk) => hex.test(chunk.slice(0, 2)))
}

// Go's `shouldEscape` in host mode lets these ASCII characters through as they are.
const hostCharacter = /^[A-Za-z0-9\-._~!$&'()*+,;=:[\]<>"]$/

/** A host with an optional port, as Go's `parseHost` admits it. */
function validHost(host: string) {
  let name = host
  let port = ''
  if (host.startsWith('[')) {
    const close = host.lastIndexOf(']')
    if (close < 0) return false
    name = host.slice(1, close)
    port = host.slice(close + 1)
    if (port !== '' && !port.startsWith(':')) return false
  } else {
    const colon = host.lastIndexOf(':')
    if (colon >= 0) {
      name = host.slice(0, colon)
      port = host.slice(colon)
    }
  }
  if (port !== '' && !/^:\d*$/.test(port)) return false
  return validHostName(name)
}

function validHostName(name: string) {
  for (let at = 0; at < name.length; at += 1) {
    const character = name[at]!
    if (character === '%') {
      const escape = name.slice(at + 1, at + 3)
      // An escaped ASCII byte in a host is refused, except `%25`, the escape of `%` itself.
      if (
        !hex.test(escape) ||
        (parseInt(escape[0]!, 16) < 8 && escape !== '25')
      ) {
        return false
      }
      at += 2
    } else if (
      character.charCodeAt(0) < 0x80 &&
      !hostCharacter.test(character)
    ) {
      return false
    }
  }
  return true
}
