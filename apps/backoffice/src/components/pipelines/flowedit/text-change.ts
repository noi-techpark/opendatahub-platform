export interface TextChange {
  from: number
  to: number
  insert: string
}

// The one replacement that turns `before` into `after`, or null when they are equal.
export function changeBetween(
  before: string,
  after: string,
): TextChange | null {
  if (before === after) return null
  let head = 0
  const shortest = Math.min(before.length, after.length)
  while (head < shortest && before[head] === after[head]) head++
  let tail = 0
  while (
    tail < shortest - head &&
    before[before.length - 1 - tail] === after[after.length - 1 - tail]
  )
    tail++
  return {
    from: head,
    to: before.length - tail,
    insert: after.slice(head, after.length - tail),
  }
}
