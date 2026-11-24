import type { Diagnostic } from '@codemirror/lint'
import type { Text } from '@codemirror/state'
import type { ValidationProblem } from '../../../composables/engine-types.ts'
import { englishText, type Translate } from './text.ts'

// Where in the source a problem points: a line, and a column when the engine knows it.
export function describeProblem(
  problem: ValidationProblem,
  t: Translate = englishText,
) {
  const where = problem.line
    ? problem.column
      ? t('backoffice.pipelines.scriptCode.problem.lineColumn', {
          line: problem.line,
          column: problem.column,
        })
      : t('backoffice.pipelines.scriptCode.problem.line', {
          line: problem.line,
        })
    : problem.path
  return t('backoffice.pipelines.scriptCode.problem.described', {
    where,
    message: problem.message,
  })
}

// Problems without a line apply to the script as a whole.
export function lineProblems(problems: ValidationProblem[]) {
  return problems.filter((problem) => problem.line !== undefined)
}

export function wholeProblems(problems: ValidationProblem[]) {
  return problems.filter((problem) => problem.line === undefined)
}

// A line past the end of the text is clamped to the last line. A column marks the word it is in,
// otherwise the whole line is marked.
export function diagnosticsFor(
  doc: Text,
  problems: ValidationProblem[],
): Diagnostic[] {
  return lineProblems(problems).map((problem) => {
    const line = doc.line(Math.min(Math.max(problem.line!, 1), doc.lines))
    let from = line.from
    let to = line.to
    if (problem.column !== undefined && problem.column <= line.length) {
      from = line.from + problem.column - 1
      const rest = line.text.slice(problem.column - 1)
      const word = /^\w+/.exec(rest)
      to = from + Math.max(word ? word[0].length : 1, 1)
    }
    return {
      from,
      to: Math.max(to, from),
      severity: 'error',
      message: problem.message,
      source: 'engine',
    }
  })
}

// The offset of the start of the problem's line, for moving the cursor there.
export function positionOf(doc: Text, problem: ValidationProblem) {
  if (problem.line === undefined) return 0
  const line = doc.line(Math.min(Math.max(problem.line, 1), doc.lines))
  return problem.column !== undefined && problem.column <= line.length
    ? line.from + problem.column - 1
    : line.from
}
