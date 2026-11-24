/**
 * Java `.properties` encoding as Keycloak reads it. The output is ASCII: every other character
 * becomes `\uXXXX`, which is right whether the loader reads Latin-1 or UTF-8.
 */
function escapeChars(text: string, special: RegExp | null): string {
  let out = ''
  for (const char of text) {
    const code = char.charCodeAt(0)
    if (char === '\\') out += '\\\\'
    else if (char === '\n') out += '\\n'
    else if (char === '\r') out += '\\r'
    else if (char === '\t') out += '\\t'
    else if (char === '\f') out += '\\f'
    else if (special?.test(char)) out += `\\${char}`
    else if (code < 0x20 || code > 0x7e) out += unicode(char)
    else out += char
  }
  return out
}

function unicode(char: string): string {
  let out = ''
  for (let i = 0; i < char.length; i++) {
    out += `\\u${char.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')}`
  }
  return out
}

export function escapeKey(key: string): string {
  return escapeChars(key, /[ =:#!]/)
}

/**
 * Keycloak runs every message through `MessageFormat`, with or without arguments, so a single
 * quote starts a quoted section there and is written doubled. Only `{0}`-style arguments may
 * appear: a literal brace would need quoting too and has no use in these messages.
 */
export function escapeValue(value: string): string {
  const stray = value.replace(/\{\d+\}/g, '').match(/[{}]/)
  if (stray) {
    throw new Error(
      `"${value}": braces other than {0}-style arguments are not supported`,
    )
  }
  const leading = value.match(/^ +/)?.[0] ?? ''
  const rest = value.slice(leading.length).replaceAll("'", "''")
  return `${'\\ '.repeat(leading.length)}${escapeChars(rest, null)}`
}

export function renderProperties(
  entries: readonly (readonly [string, string])[],
  header: string,
): string {
  const lines = entries.map(
    ([key, value]) => `${escapeKey(key)}=${escapeValue(value)}`,
  )
  return `# ${header}\n${lines.join('\n')}\n`
}
