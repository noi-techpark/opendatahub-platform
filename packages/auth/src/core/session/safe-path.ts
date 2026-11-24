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
  return `${url.pathname}${url.search}${url.hash}`
}

export function currentPath(): string {
  const { pathname, search, hash } = window.location
  return `${pathname}${search}${hash}`
}
