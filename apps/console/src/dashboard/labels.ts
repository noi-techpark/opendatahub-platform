import type { Options } from '@opendatahub/widgets/core'

const LONGEST = 32

const clip = (text: string): string => {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > LONGEST ? `${flat.slice(0, LONGEST - 1)}…` : flat
}

const text = (value: unknown): string =>
  typeof value === 'string' ? value : ''

/**
 * What tells one layout widget from another of its kind: the words in it. Several headings or
 * links share a name, so "Remove Section title" would not say which one; the detail does.
 */
export function detailOf(type: string, options: Options): string {
  switch (type) {
    case 'console.section-title':
      return clip(text(options.title))
    case 'console.text':
      return clip(text(options.text))
    default:
      return ''
  }
}

/** The title a person gave a widget that is framed as a tile, shown in its title bar in place of the widget's own name. */
export function titleOf(type: string, options: Options): string {
  return type === 'console.link' ? text(options.title).trim() : ''
}
