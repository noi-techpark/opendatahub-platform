const problemBase = 'https://opendatahub.com/problems/'

export class ApiError extends Error {
  // The problem type without its URI prefix, such as `paused` or `run-active`.
  readonly kind: string
  // The pauses holding a run, for a `paused` problem.
  readonly pauses: string[]

  // What the server said, in its own language; empty when it said nothing.
  readonly detail: string

  constructor(
    public status: number,
    detail: string,
    problem?: { type?: string; pauses?: unknown },
  ) {
    super(detail || `HTTP ${status}`)
    this.detail = detail
    this.name = 'ApiError'
    this.kind = problem?.type?.startsWith(problemBase)
      ? problem.type.slice(problemBase.length)
      : ''
    this.pauses = Array.isArray(problem?.pauses)
      ? problem.pauses.filter((key) => typeof key === 'string')
      : []
  }
}

export function result<T>(response: {
  data?: T
  error?: unknown
  response: Response
}): T {
  if (response.response.ok && response.data !== undefined) return response.data
  const problem = response.error as
    | { detail?: string; title?: string; type?: string; pauses?: unknown }
    | undefined
  throw new ApiError(
    response.response.status,
    problem?.detail || problem?.title || '',
    problem,
  )
}

export function succeeded(response: { error?: unknown; response: Response }) {
  if (response.response.ok) return
  result(response)
}

// A run refused because a pause holds its flow or target; the same request with force overrides.
export function isPaused(error: unknown): error is ApiError {
  return (
    error instanceof ApiError && error.status === 409 && error.kind === 'paused'
  )
}

export function isNotFound(error: unknown) {
  return error instanceof ApiError && error.status === 404
}

export function retryRead(count: number, error: Error) {
  if (error instanceof ApiError && error.status < 500) return false
  return count < 2
}
