import { createState } from '@opendatahub/auth'
import { QueryClient } from '@tanstack/vue-query'
import { describe, expect, it } from 'vitest'
import { followSession } from './session-queries.ts'

function setup() {
  const recovered = createState(0)
  const endings: (() => void)[] = []
  const client = new QueryClient()
  const stop = followSession(
    {
      recovered,
      onEnd: (listener: () => void) => {
        endings.push(listener)
        return () => undefined
      },
    },
    client,
  )
  return { recovered, endings, client, stop }
}

describe('followSession', () => {
  it('loads the queries again when a lapsed session is recovered', async () => {
    const { recovered, client } = setup()
    let reads = 0
    await client.fetchQuery({
      queryKey: ['engine', 'runs'],
      queryFn: () => ++reads,
      staleTime: Infinity,
    })
    client.setQueryDefaults(['engine'], { queryFn: () => ++reads })
    recovered.set(1)
    await client.isFetching()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(client.getQueryState(['engine', 'runs'])?.isInvalidated).toBe(true)
  })

  it('drops everything when the session ends', async () => {
    const { endings, client } = setup()
    client.setQueryData(['collection', 'a'], 1)
    endings.forEach((listener) => listener())
    expect(client.getQueryCache().getAll()).toHaveLength(0)
  })

  it('stops following', () => {
    const { recovered, client, stop } = setup()
    client.setQueryData(['x'], 1)
    stop()
    recovered.set(1)
    expect(client.getQueryState(['x'])?.isInvalidated).toBe(false)
  })
})
