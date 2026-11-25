import { describe, expect, it } from 'vitest'
import { english } from '../../../../test/english.ts'
import { Text } from '@codemirror/state'
import {
  describeProblem,
  diagnosticsFor,
  lineProblems,
  positionOf,
  wholeProblems,
} from './problems.ts'

const doc = Text.of(['import os', 'def main(ctx)', '    return 1'])

describe('script problems', () => {
  it('marks the word at a column', () => {
    const [found] = diagnosticsFor(doc, [
      { path: 'content', line: 2, column: 5, message: "expected ':'" },
    ])
    expect(found).toMatchObject({ from: 14, to: 18, severity: 'error' })
    expect(found!.message).toBe("expected ':'")
  })

  it('marks the whole line without a column', () => {
    const [found] = diagnosticsFor(doc, [
      { path: 'content', line: 3, message: 'unexpected indent' },
    ])
    expect(found).toMatchObject({ from: 24, to: 36 })
  })

  it('clamps a line past the end', () => {
    const [found] = diagnosticsFor(doc, [
      { path: 'content', line: 99, message: 'unexpected end of file' },
    ])
    expect(found!.from).toBe(24)
  })

  it('leaves problems without a line out of the gutter', () => {
    const problems = [
      { path: 'content', message: 'the script is empty' },
      { path: 'content', line: 1, message: 'bad' },
    ]
    expect(diagnosticsFor(doc, problems)).toHaveLength(1)
    expect(lineProblems(problems)).toHaveLength(1)
    expect(wholeProblems(problems)).toEqual([problems[0]])
  })

  it('describes a problem with its place', () => {
    expect(
      describeProblem(
        { path: 'content', line: 4, column: 2, message: 'bad' },
        english,
      ),
    ).toBe('Line 4, column 2: bad')
    expect(
      describeProblem({ path: 'language', message: 'not python' }, english),
    ).toBe('language: not python')
  })

  it('describes a problem in the language of the translator', () => {
    const translate = (key: string, values: Record<string, unknown> = {}) =>
      key.endsWith('lineColumn')
        ? `Riga ${values.line}, colonna ${values.column}`
        : `${values.where}: ${values.message}`
    expect(
      describeProblem(
        { path: 'content', line: 4, column: 2, message: 'bad' },
        translate as never,
      ),
    ).toBe('Riga 4, colonna 2: bad')
  })

  it('finds where to put the cursor', () => {
    expect(
      positionOf(doc, { path: 'content', line: 2, column: 5, message: 'x' }),
    ).toBe(14)
    expect(positionOf(doc, { path: 'content', message: 'x' })).toBe(0)
  })
})
