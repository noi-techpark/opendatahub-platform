/** Where a bearer may go: one origin, and the paths under one prefix that ends in `/`. */
export interface BearerScope {
  origin: string
  path: string
}

// Percent-encoded dots, slashes and backslashes survive the URL parser and may be decoded into a
// path segment by a server or a proxy behind it, which would walk out of the prefix.
const encodedSeparator = /%2e|%2f|%5c/i

/** The scope of an API's address: its origin and its path, as the URL parser normalises it. */
export function scopeOf(apiUrl: string): BearerScope {
  const url = new URL(apiUrl)
  if (encodedSeparator.test(url.pathname)) {
    throw new Error(`${apiUrl} has an encoded separator in its path.`)
  }
  const path = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`
  return { origin: url.origin, path }
}

/**
 * Whether `address` is under one of the scopes. The URL parser has already resolved `.` and `..`
 * segments, `%2e` included; a path under a prefix other than `/` must hold no encoded separator.
 */
export function inScope(
  address: string,
  scopes: readonly BearerScope[],
): boolean {
  const url = new URL(address)
  return scopes.some(
    (scope) =>
      url.origin === scope.origin &&
      url.pathname.startsWith(scope.path) &&
      (scope.path === '/' || !encodedSeparator.test(url.pathname)),
  )
}
