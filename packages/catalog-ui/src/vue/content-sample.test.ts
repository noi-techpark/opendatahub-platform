import { afterEach, describe, expect, it, vi } from 'vitest'
import { FeedError } from './live-feed.ts'
import { loadContentSample } from './content-sample.ts'

afterEach(() => vi.unstubAllGlobals())

const url = 'https://tourism.api.opendatahub.com/v1/Poi?pagesize=3'

function answer(response: Response) {
  const fetcher = vi.fn(async () => response)
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

async function failure(promise: Promise<unknown>) {
  try {
    await promise
  } catch (error) {
    return error as FeedError
  }
  throw new Error('did not fail')
}

describe('loadContentSample', () => {
  it('reads the records once and asks for JSON', async () => {
    const fetcher = answer(
      new Response('{"TotalResults":9,"Items":[{"Id":"a"}]}'),
    )
    const sample = await loadContentSample(url)
    expect(sample).toMatchObject({ shown: 1, total: 9, empty: false })
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher).toHaveBeenCalledWith(url, {
      headers: { Accept: 'application/json' },
      signal: undefined,
    })
  })

  it('reports an answer with no records as empty', async () => {
    answer(new Response('{"Items":[]}'))
    expect((await loadContentSample(url)).empty).toBe(true)
  })

  it('names a refusal by its status', async () => {
    answer(new Response('no', { status: 503 }))
    const error = await failure(loadContentSample(url))
    expect([error.reason, error.status]).toEqual(['status', 503])
  })

  it('names an answer that is not JSON, one that is too big and a URL that is not http', async () => {
    answer(new Response('<html>'))
    expect((await failure(loadContentSample(url))).reason).toBe('format')
    answer(new Response('{"Items":[]}'))
    expect((await failure(loadContentSample(url, undefined, 4))).reason).toBe(
      'size',
    )
    const fetcher = answer(new Response('{}'))
    expect(
      (await failure(loadContentSample('file:///etc/passwd'))).reason,
    ).toBe('url')
    expect(fetcher).not.toHaveBeenCalled()
  })
})
