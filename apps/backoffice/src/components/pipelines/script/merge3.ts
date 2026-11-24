interface Hunk {
  start: number
  end: number
  lines: string[]
}

// A cap on the LCS table; beyond it two revisions are treated as not mergeable.
const maxCells = 4_000_000

function hunksOf(base: string[], other: string[]): Hunk[] | null {
  let head = 0
  while (
    head < base.length &&
    head < other.length &&
    base[head] === other[head]
  )
    head++
  let tail = 0
  while (
    tail < base.length - head &&
    tail < other.length - head &&
    base[base.length - 1 - tail] === other[other.length - 1 - tail]
  )
    tail++
  const a = base.slice(head, base.length - tail)
  const b = other.slice(head, other.length - tail)
  if ((a.length + 1) * (b.length + 1) > maxCells) return null

  const width = b.length + 1
  const table = new Int32Array((a.length + 1) * width)
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      table[i * width + j] =
        a[i] === b[j]
          ? table[(i + 1) * width + j + 1]! + 1
          : Math.max(table[(i + 1) * width + j]!, table[i * width + j + 1]!)

  const hunks: Hunk[] = []
  let open: Hunk | undefined
  const close = () => {
    if (open) hunks.push(open)
    open = undefined
  }
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      close()
      i++
      j++
      continue
    }
    open ??= { start: head + i, end: head + i, lines: [] }
    const insert =
      j < b.length &&
      (i === a.length ||
        table[i * width + j + 1]! >= table[(i + 1) * width + j]!)
    if (insert) {
      open.lines.push(b[j]!)
      j++
    } else {
      i++
      open.end = head + i
    }
  }
  close()
  return hunks
}

const overlap = (x: Hunk, y: Hunk) => x.start <= y.end && y.start <= x.end

const sameChange = (x: Hunk, y: Hunk) =>
  x.start === y.start &&
  x.end === y.end &&
  x.lines.length === y.lines.length &&
  x.lines.every((line, index) => line === y.lines[index])

// Applies `ours` and `theirs`, two edits of `base`, as one text. Changes to different lines
// merge; two edits that touch the same lines (or neither can be told apart) give null.
export function mergeThreeWay(
  base: string,
  ours: string,
  theirs: string,
): string | null {
  if (ours === theirs) return ours
  if (ours === base) return theirs
  if (theirs === base) return ours
  const lines = base.split('\n')
  const mine = hunksOf(lines, ours.split('\n'))
  const other = hunksOf(lines, theirs.split('\n'))
  if (!mine || !other) return null

  const out: string[] = []
  let position = 0
  let x = 0
  let y = 0
  const apply = (hunk: Hunk) => {
    out.push(...lines.slice(position, hunk.start), ...hunk.lines)
    position = hunk.end
  }
  while (x < mine.length || y < other.length) {
    const a = mine[x]
    const b = other[y]
    if (a && b && overlap(a, b)) {
      if (!sameChange(a, b)) return null
      apply(a)
      x++
      y++
    } else if (a && (!b || a.start < b.start)) {
      apply(a)
      x++
    } else if (b) {
      apply(b)
      y++
    }
  }
  out.push(...lines.slice(position))
  return out.join('\n')
}
