/** One or two letters for the avatar: the first letters of the first and last word of the name. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const first = words[0]
  if (!first) return ''
  const last = words.length > 1 ? words[words.length - 1] : undefined
  return [first, last]
    .filter((word): word is string => word !== undefined)
    .map((word) => Array.from(word)[0])
    .join('')
}
