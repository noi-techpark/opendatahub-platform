import { ApiError } from '../api/result.ts'
import type { ValidationProblem } from './engine-types.ts'

// An ApiError that keeps the `problems` list of a validation or invalid-bindings answer.
export class ProblemError extends ApiError {
  readonly problems: ValidationProblem[]

  constructor(
    status: number,
    message: string,
    problem?: { type?: string; problems?: unknown },
  ) {
    super(status, message, problem)
    this.name = 'ProblemError'
    this.problems = Array.isArray(problem?.problems)
      ? problem.problems.filter(isProblem)
      : []
  }
}

function isProblem(value: unknown): value is ValidationProblem {
  const candidate = value as Partial<ValidationProblem> | null
  return (
    typeof candidate?.path === 'string' && typeof candidate.message === 'string'
  )
}

// Like `result`, but a failure carries the problems the engine listed.
export function problemResult<T>(response: {
  data?: T
  error?: unknown
  response: Response
}): T {
  if (response.response.ok && response.data !== undefined) return response.data
  const problem = response.error as
    | { detail?: string; title?: string; type?: string; problems?: unknown }
    | undefined
  throw new ProblemError(
    response.response.status,
    problem?.detail || problem?.title || '',
    problem,
  )
}

export function problemsOf(error: unknown): ValidationProblem[] {
  return error instanceof ProblemError ? error.problems : []
}
