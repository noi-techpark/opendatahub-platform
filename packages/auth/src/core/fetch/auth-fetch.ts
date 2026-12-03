import { inScope, type BearerScope } from './scope.ts'

export interface AuthFetchDeps {
  fetch: typeof fetch
  accessToken: () => string
  /** Counts the endings of a session; a request is never sent again across one. */
  epoch: () => number
  /** Whether a request refused with 401 may be sent again with the current token. */
  unauthorized: (sentToken: string, sentEpoch: number) => Promise<boolean>
  /**
   * Resolves once the session is known to be held or not. A request for an API of the session waits
   * for it, so a page drawn from a hint never asks without the token it is about to get. If the
   * session turns out to be gone, the held request is sent anonymously, like any request of a
   * signed-out session.
   */
  settled: () => Promise<void>
  /** Where the bearer goes; any other request goes out untouched. */
  scopes: readonly BearerScope[]
  /**
   * What a request that carries the bearer does with a redirect. `error` keeps a redirect from
   * taking the bearer to a path outside the scopes.
   */
  redirect?: RequestRedirect
}

function withBearer(
  request: Request,
  token: string,
  redirect: RequestRedirect | undefined,
): Request {
  const sent = redirect ? new Request(request, { redirect }) : request
  sent.headers.set('Authorization', `Bearer ${token}`)
  return sent
}

/**
 * Adds the bearer to requests within the scopes and sends a request refused with 401 once
 * more after the session renewed its token. A 401 means the server did not act on the request, so
 * any method is safe to send again. Without a session the request goes out anonymously.
 */
export function createAuthFetch(deps: AuthFetchDeps): typeof fetch {
  return async (input, init) => {
    const request = new Request(input, init)
    if (inScope(request.url, deps.scopes)) await deps.settled()
    const token = deps.accessToken()
    const epoch = deps.epoch()
    if (!token || !inScope(request.url, deps.scopes)) return deps.fetch(request)
    // A sent request cannot be sent again: its body is spent. The copy is made while it is whole.
    const again = request.clone()
    const response = await deps.fetch(withBearer(request, token, deps.redirect))
    if (response.status !== 401) return response
    if (!(await deps.unauthorized(token, epoch))) return response
    return deps.fetch(withBearer(again, deps.accessToken(), deps.redirect))
  }
}
