export type LinkVariant = 'primary' | 'secondary'

export type SearchLink = { label: string; href: string; variant: LinkVariant }

const base = 'https://relative.invalid'

/** An absolute http(s) URL or a relative one; `javascript:`, `data:` and the like are not links. */
export function isSafeHref(href: string): boolean {
  try {
    const { protocol } = new URL(href, base)
    return protocol === 'https:' || protocol === 'http:'
  } catch {
    return false
  }
}

/**
 * The link buttons the host asked for, as a JSON array of `{ label, href, variant }`, `variant` being
 * `primary` or `secondary` (the default, also for an unknown value). Malformed JSON, entries without a
 * text label and entries whose href is not http(s) or relative are dropped.
 */
export function parseLinks(value: string | undefined): SearchLink[] {
  if (!value) return []
  let parsed: unknown
  try {
    parsed = JSON.parse(value)
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) return []
  const links: SearchLink[] = []
  for (const entry of parsed) {
    if (typeof entry !== 'object' || entry === null) continue
    const { label, href, variant } = entry as Record<string, unknown>
    if (typeof label !== 'string' || typeof href !== 'string') continue
    const text = label.trim()
    const target = href.trim()
    if (text && target && isSafeHref(target)) {
      links.push({
        label: text,
        href: target,
        variant: variant === 'primary' ? 'primary' : 'secondary',
      })
    }
  }
  return links
}
