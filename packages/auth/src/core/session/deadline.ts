/**
 * Runs `use` with a `send` whose requests are abandoned `ms` milliseconds after this call, so a
 * token endpoint that does not answer never holds a sign-in for ever.
 */
export async function withDeadline<T>(
  send: typeof fetch,
  ms: number,
  use: (send: typeof fetch) => Promise<T>,
): Promise<T> {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), ms)
  try {
    return await use((input, init) =>
      send(input, { ...init, signal: abort.signal }),
    )
  } finally {
    clearTimeout(timer)
  }
}
