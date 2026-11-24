/** The URL when it is an absolute http or https one, else nothing: the only kind a page links to. */
export function httpUrl(value: string | null | undefined): string | undefined {
  return linkable(value, ['http:', 'https:'])
}

/** Where to ask for access: a web page or a mail address. */
export function accessRequestUrl(
  value: string | null | undefined,
): string | undefined {
  return linkable(value, ['http:', 'https:', 'mailto:'])
}

function linkable(
  value: string | null | undefined,
  protocols: string[],
): string | undefined {
  if (!value) return undefined
  try {
    const url = new URL(value)
    return protocols.includes(url.protocol) ? value : undefined
  } catch {
    return undefined
  }
}
