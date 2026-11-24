export interface AuthFetchDeps {
  fetch: typeof fetch
  accessToken: () => string
  /** Counts the endings of a session; a request is never sent again across one. */
  epoch: () => number
  /** Whether a request refused with 401 may be sent again with the current token. */
  unauthorized: (sentToken: string, sentEpoch: number) => Promise<boolean>
  /** Origins that receive the bearer; any other request goes out untouched. */
  origins: readonly string[]
}

function withBearer(request: Request, token: string): Request {
  request.headers.set('Authorization', `Bearer ${token}`)
  return request
}

/**
 * Adds the bearer to requests for the listed origins and sends a request refused with 401 once
 * more after the session renewed its token. A 401 means the server did not act on the request, so
 * any method is safe to send again. Without a session the request goes out anonymously.
 */
export function createAuthFetch(deps: AuthFetchDeps): typeof fetch {
  return async (input, init) => {
    const request = new Request(input, init)
    const token = deps.accessToken()
    const epoch = deps.epoch()
    const origin = new URL(request.url).origin
    if (!token || !deps.origins.includes(origin)) return deps.fetch(request)
    // A sent request cannot be sent again: its body is spent. The copy is made while it is whole.
    const again = request.clone()
    const response = await deps.fetch(withBearer(request, token))
    if (response.status !== 401) return response
    if (!(await deps.unauthorized(token, epoch))) return response
    return deps.fetch(withBearer(again, deps.accessToken()))
  }
}
