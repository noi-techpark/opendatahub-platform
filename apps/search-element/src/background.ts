/**
 * Over a pure white patch of the image, a black veil of 0.6 leaves #666, on which white text keeps
 * 5.7:1 and large text far more, so WCAG AA holds for the default colours whatever the picture.
 */
export const minimumOverlay = 0.6

export type Background = { image: string; overlay: number }

/**
 * The picture behind the band: an http(s) or relative URL, resolved against the page, and the
 * strength of the veil of the band's colour laid over it, between `minimumOverlay` and 1. A missing
 * or unsafe URL gives none; a missing or unreadable overlay is the minimum.
 */
export function resolveBackground(
  image: string | null | undefined,
  overlay: string | null | undefined,
  base: string,
): Background | undefined {
  const href = image?.trim()
  if (!href) return undefined
  let url: URL
  try {
    url = new URL(href, base)
  } catch {
    return undefined
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined
  return { image: url.href, overlay: overlayOf(overlay) }
}

function overlayOf(value: string | null | undefined): number {
  const parsed = value?.trim() ? Number(value) : Number.NaN
  if (!Number.isFinite(parsed)) return minimumOverlay
  return Math.min(1, Math.max(minimumOverlay, parsed))
}

/**
 * The band's custom properties for a background. A serialised URL percent-encodes quotes,
 * backslashes and line breaks, so it cannot leave the CSS string it is put in.
 */
export function backgroundStyle(background: Background) {
  return {
    '--image': `url("${background.image}")`,
    '--overlay': `${Math.round(background.overlay * 100)}%`,
  }
}
