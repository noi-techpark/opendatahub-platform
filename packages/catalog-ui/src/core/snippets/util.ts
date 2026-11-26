import type { Target } from './types.ts'

/** Joins the lines that are set; `false` and `undefined` drop out, so a line can depend on a condition. */
export function lines(...parts: (string | false | undefined)[]): string {
  return parts
    .filter((part): part is string => typeof part === 'string')
    .join('\n')
}

export function indent(text: string, by: string): string {
  return text
    .split('\n')
    .map((line) => (line === '' ? line : by + line))
    .join('\n')
}

const queryStart = (url: string) => url.indexOf('?')

/** The URL as a server receives it: a fragment is never sent. */
export function withoutFragment(url: string): string {
  const at = url.indexOf('#')
  return at < 0 ? url : url.slice(0, at)
}

/**
 * The URL without the given query parameters, compared by lower-cased name (the APIs bind names that way) and
 * without its fragment; every other pair keeps its original spelling.
 */
export function withoutParams(url: string, names: readonly string[]): string {
  const whole = withoutFragment(url)
  const at = queryStart(whole)
  if (at < 0) return whole
  const drop = names.map((name) => name.toLowerCase())
  const kept = whole
    .slice(at + 1)
    .split('&')
    .filter(
      (pair) =>
        pair !== '' && !drop.includes((pair.split('=')[0] ?? '').toLowerCase()),
    )
  return kept.length > 0
    ? `${whole.slice(0, at)}?${kept.join('&')}`
    : whole.slice(0, at)
}

/** `?` for the first parameter of a URL, `&` for the next. */
export function querySeparator(url: string): '?' | '&' {
  return queryStart(url) < 0 ? '?' : '&'
}

/** The URL with parameters set, replacing any of the same name the access URL already carries. */
export function withParams(
  url: string,
  params: Record<string, string | number>,
): string {
  const base = withoutParams(url, Object.keys(params))
  const added = Object.entries(params)
    .map(([name, value]) => `${name}=${value}`)
    .join('&')
  return `${base}${querySeparator(base)}${added}`
}

/** `scheme://authority` of a URL as it is spelled, the part a token is bound to; empty when there is none. */
export function originOf(url: string): string {
  return /^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/i.exec(url)?.[0] ?? ''
}

/**
 * The URL with what `java.net.URI` and `urllib` refuse after the authority written as percent escapes: controls,
 * space, quotes, angle brackets, backslash, caret, backtick, braces, bar, square brackets and a lone `%`. A URL
 * that is already encoded is unchanged.
 */
export function encodeUnsafe(url: string): string {
  const origin = originOf(url)
  const rest = url.slice(origin.length).replace(/%(?![0-9A-Fa-f]{2})/g, '%25')
  const escaped = [...rest].map((char) => {
    const code = char.charCodeAt(0)
    const unsafe =
      code <= 0x20 || code === 0x7f || '"<>\\^`{|}[]'.includes(char)
    return unsafe
      ? `%${code.toString(16).toUpperCase().padStart(2, '0')}`
      : char
  })
  return origin + escaped.join('')
}

/** A string literal in double quotes with the characters each language needs escaped. */
export function quote(value: string): string {
  return JSON.stringify(value)
}

export function shellQuote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`
}

/** File name stem of a distribution, kept to `[a-z0-9-]` because it reaches shell text: `parking-stations.inventory` gives `parking-stations-inventory`. */
export function fileStem(distribution: Target): string {
  return distribution.id.toLowerCase().replace(/[^a-z0-9-]+/g, '-')
}

/** The page size a snippet asks for: its default, or the data service's maximum when that is lower. */
export function pageSize(target: Target, preferred: number): number {
  const max = target.maxPageSize
  return max === undefined ? preferred : Math.min(preferred, max)
}
