/** A tool's name as the stacked words of its wordmark: the first word, then the rest. */
export function wordmarkOf(label: string): string[] {
  const words = label.trim().split(/\s+/).filter(Boolean)
  const [first, ...rest] = words
  if (!first) return []
  return rest.length === 0 ? [first] : [first, rest.join(' ')]
}

/** The two letters in the box before a tool in the sidebar. */
export function badgeOf(label: string): string {
  const words = label.trim().split(/\s+/).filter(Boolean)
  const letters =
    words.length > 1
      ? words.slice(0, 2).map((word) => Array.from(word)[0] ?? '')
      : Array.from(words[0] ?? '').slice(0, 2)
  return letters.join('').toUpperCase()
}
