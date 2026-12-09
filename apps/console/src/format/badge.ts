/** The two letters in the box before a tool in the sidebar. */
export function badgeOf(label: string): string {
  const words = label.trim().split(/\s+/).filter(Boolean)
  const letters =
    words.length > 1
      ? words.slice(0, 2).map((word) => Array.from(word)[0] ?? '')
      : Array.from(words[0] ?? '').slice(0, 2)
  return letters.join('').toUpperCase()
}
