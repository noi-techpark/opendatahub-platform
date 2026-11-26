/** A path of this origin, never a URL that would send the person elsewhere after sign-in. */
export function safePath(path: string | null | undefined): string {
  if (!path) return '/'
  let url: URL
  try {
    url = new URL(path, window.location.origin)
  } catch {
    return '/'
  }
  if (url.origin !== window.location.origin) return '/'
  const local = `${url.pathname}${url.search}${url.hash}`
  // A dot segment can leave `//` at the front, which a redirect reads as another host.
  return local.startsWith('//') ? '/' : local
}

export function currentPath(): string {
  const { pathname, search, hash } = window.location
  return `${pathname}${search}${hash}`
}

function trimmed(path: string): string {
  return path.replace(/\/+$/, '')
}

/**
 * Whether the page is the callback page, where a sign-in is completed; leaving it for a new one
 * would start the sign-in over for ever.
 */
export function onCallbackPath(callbackPath: string): boolean {
  return trimmed(window.location.pathname) === trimmed(callbackPath)
}
