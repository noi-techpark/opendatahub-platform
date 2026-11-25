import { describe, expect, it } from 'vitest'
import { changeBetween, type TextChange } from './text-change.ts'

function apply(text: string, change: TextChange | null) {
  return change
    ? text.slice(0, change.from) + change.insert + text.slice(change.to)
    : text
}

describe('changeBetween', () => {
  it.each([
    ['', ''],
    ['abc', 'abc'],
    ['abc', 'abXc'],
    ['abc', 'ac'],
    ['abc', ''],
    ['', 'abc'],
    ['aaa', 'aa'],
    ['aa', 'aaa'],
    ['a: 1\nb: 2\n', 'a: 1\nc: 3\nb: 2\n'],
    ['one\ntwo\nthree', 'one\nthree'],
  ])('turns %j into %j with one replacement', (before, after) => {
    expect(apply(before, changeBetween(before, after))).toBe(after)
  })

  it('says nothing changed for equal texts', () => {
    expect(changeBetween('same', 'same')).toBeNull()
  })

  it('keeps the replacement to the lines that differ', () => {
    const change = changeBetween('a: 1\nb: 2\nc: 3\n', 'a: 1\nb: 9\nc: 3\n')
    expect(change).toEqual({ from: 8, to: 9, insert: '9' })
  })
})
