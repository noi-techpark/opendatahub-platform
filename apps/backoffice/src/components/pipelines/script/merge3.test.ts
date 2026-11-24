import { describe, expect, it } from 'vitest'
import { mergeThreeWay } from './merge3.ts'

const base = ['a', 'b', 'c', 'd', 'e', 'f'].join('\n')

describe('mergeThreeWay', () => {
  it('keeps both edits when they touch different lines', () => {
    const ours = base.replace('b', 'B')
    const theirs = base.replace('e', 'E')
    expect(mergeThreeWay(base, ours, theirs)).toBe(
      ['a', 'B', 'c', 'd', 'E', 'f'].join('\n'),
    )
  })

  it('takes the other side when one side did not change', () => {
    const theirs = base.replace('c', 'C')
    expect(mergeThreeWay(base, base, theirs)).toBe(theirs)
    expect(mergeThreeWay(base, theirs, base)).toBe(theirs)
  })

  it('merges an insertion and a deletion apart from each other', () => {
    const ours = ['a', 'new', 'b', 'c', 'd', 'e', 'f'].join('\n')
    const theirs = ['a', 'b', 'c', 'd', 'f'].join('\n')
    expect(mergeThreeWay(base, ours, theirs)).toBe(
      ['a', 'new', 'b', 'c', 'd', 'f'].join('\n'),
    )
  })

  it('accepts the same change made on both sides', () => {
    const same = base.replace('c', 'C')
    expect(mergeThreeWay(base, same, same)).toBe(same)
    const both = base.replace('c', 'C').replace('a', 'A')
    expect(mergeThreeWay(base, both, base.replace('c', 'C'))).toBe(both)
  })

  it('gives null when both sides change the same line differently', () => {
    expect(
      mergeThreeWay(base, base.replace('c', 'X'), base.replace('c', 'Y')),
    ).toBeNull()
  })

  it('gives null for edits on neighbouring lines, as git does', () => {
    expect(
      mergeThreeWay(base, base.replace('b', 'B'), base.replace('c', 'C')),
    ).toBeNull()
  })

  it('merges edits at the start and the end', () => {
    const ours = `top\n${base}`
    const theirs = `${base}\nbottom`
    expect(mergeThreeWay(base, ours, theirs)).toBe(`top\n${base}\nbottom`)
  })

  it('gives null for inputs too large to compare', () => {
    const big = Array.from({ length: 3000 }, (_, i) => `line ${i}`)
    const ours = big.map((line, i) => (i % 2 ? `ours ${i}` : line)).join('\n')
    const theirs = big
      .map((line, i) => (i % 2 ? line : `theirs ${i}`))
      .join('\n')
    expect(mergeThreeWay(big.join('\n'), ours, theirs)).toBeNull()
  })
})
