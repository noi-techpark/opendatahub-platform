import {
  locate,
  stepLocation,
  type FlowDoc,
  type Path,
} from '../../../flowdoc/index.ts'
import type { ValidationProblem } from '../../../composables/engine-types.ts'

export interface MappedProblem {
  path: string
  message: string
  line: number | null
  column: number | null
  scope: 'step' | 'flow'
  // The step the problem belongs to, in the text that was validated.
  stepId: string | null
  // Where inside the step (or the flow): `with.features`, `retry.maxAttempts`, `params.size`.
  field: string
}

const token = /([^.[\]]+)|\[(\d+)\]/g

// `steps[2].with.features` as the segments `['steps', 2, 'with', 'features']`.
export function parsePath(path: string): Path {
  const segments: Path = []
  for (const match of path.matchAll(token)) {
    segments.push(match[1] !== undefined ? match[1] : Number(match[2]))
  }
  return segments
}

function fieldText(segments: Path): string {
  let text = ''
  for (const segment of segments) {
    if (typeof segment === 'number') {
      text += `[${segment}]`
    } else {
      text += text === '' ? segment : `.${segment}`
    }
  }
  return text
}

function stepIdAt(flow: FlowDoc, index: number): string | null {
  const steps = flow.definition?.steps
  const step: unknown = Array.isArray(steps) ? steps[index] : undefined
  const id = (step as { id?: unknown } | undefined)?.id
  return typeof id === 'string' && id !== '' ? id : null
}

// The deepest part of the path that exists in the text, since a problem may name what is missing.
function position(
  flow: FlowDoc,
  segments: Path,
): { line: number; column: number } | null {
  for (let length = segments.length; length > 0; length--) {
    const found = locate(flow, segments.slice(0, length))
    if (found) {
      return found
    }
  }
  return null
}

// Attaches every problem to the step and field it names. `flow` is the text that was
// validated: indexes in the paths refer to it, not to the text being edited now.
export function mapProblems(
  flow: FlowDoc,
  problems: ValidationProblem[],
): MappedProblem[] {
  return problems.map((problem) => {
    const segments = parsePath(problem.path)
    const index = segments[0] === 'steps' ? segments[1] : undefined
    const stepId = typeof index === 'number' ? stepIdAt(flow, index) : null
    const inStep = stepId !== null
    const found = position(flow, segments)
    const own = inStep ? stepLocation(flow, stepId) : null
    return {
      path: problem.path,
      message: problem.message,
      line: problem.line ?? found?.line ?? own?.start ?? null,
      column:
        problem.column ??
        (problem.line === undefined ? found?.column : null) ??
        null,
      scope: inStep ? 'step' : 'flow',
      stepId,
      field: fieldText(inStep ? segments.slice(2) : segments),
    }
  })
}

function within(field: string, key: string): boolean {
  return (
    field === key || field.startsWith(`${key}.`) || field.startsWith(`${key}[`)
  )
}

// The problems that sit on `key` or below it; the empty key is the whole step or flow.
export function problemsAt(
  problems: MappedProblem[],
  stepId: string | null,
  key: string,
): MappedProblem[] {
  return problems.filter(
    (problem) =>
      problem.stepId === stepId && (key === '' || within(problem.field, key)),
  )
}

export function problemLabel(problem: MappedProblem): string {
  const where = problem.stepId ? `${problem.stepId}: ` : ''
  return `${where}${problem.message}`
}
