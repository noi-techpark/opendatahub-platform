const problemBase = 'https://opendatahub.com/problems/'

export class ApiError extends Error {
  /** The problem type without its URI prefix, such as `invalid-request`. */
  readonly kind: string

  constructor(
    readonly status: number,
    message: string,
    problem?: { type?: string },
  ) {
    super(message)
    this.name = 'ApiError'
    this.kind = problem?.type?.startsWith(problemBase)
      ? problem.type.slice(problemBase.length)
      : ''
  }
}

/** The data of an openapi-fetch response, or an `ApiError` carrying the API's problem. */
export function result<T>(response: {
  data?: T
  error?: unknown
  response: Response
}): T {
  if (response.response.ok && response.data !== undefined) return response.data
  const problem = response.error as
    { detail?: string; title?: string; type?: string } | undefined
  throw new ApiError(
    response.response.status,
    problem?.detail || problem?.title || 'The request could not be completed.',
    problem,
  )
}

export function isNotFound(error: unknown) {
  return error instanceof ApiError && error.status === 404
}

/** Reads are tried again twice, unless the API answered with a client error. */
export function retryRead(count: number, error: Error) {
  if (error instanceof ApiError && error.status < 500) return false
  return count < 2
}
