export type FeedFailure = 'status' | 'size' | 'format' | 'url' | 'timeout'

export class FeedError extends Error {
  constructor(
    readonly reason: FeedFailure,
    readonly status?: number,
  ) {
    super(reason)
    this.name = 'FeedError'
  }
}

/** The body as text, read in pieces and given up on as soon as it passes the cap, whatever the headers said. */
export async function readCapped(response: Response, cap: number) {
  if (!response.body) {
    const text = await response.text()
    if (new TextEncoder().encode(text).length > cap) throw new FeedError('size')
    return text
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let received = 0
  let text = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    received += value.byteLength
    if (received > cap) {
      await reader.cancel()
      throw new FeedError('size')
    }
    text += decoder.decode(value, { stream: true })
  }
  return text + decoder.decode()
}
