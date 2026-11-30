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

/** The body as bytes, read in pieces and given up on as soon as it passes the cap, whatever the headers said. */
export async function readCappedBytes(response: Response, cap: number) {
  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer())
    if (bytes.length > cap) throw new FeedError('size')
    return bytes
  }
  const reader = response.body.getReader()
  const pieces: Uint8Array[] = []
  let received = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    received += value.byteLength
    if (received > cap) {
      await reader.cancel()
      throw new FeedError('size')
    }
    pieces.push(value)
  }
  return new Uint8Array(await new Blob(pieces as BlobPart[]).arrayBuffer())
}

/** The body as text, under the same cap. */
export async function readCapped(response: Response, cap: number) {
  return new TextDecoder().decode(await readCappedBytes(response, cap))
}
