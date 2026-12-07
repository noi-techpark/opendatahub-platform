import { describe, expect, it, vi } from 'vitest'
import { createApiClients } from './clients.ts'

const config = {
  catalogApiUrl: 'http://catalog.localhost:8800',
  iamUrl: 'http://account.localhost:8800',
}

function recorder(body: unknown = []) {
  return vi.fn<typeof fetch>(async () => Response.json(body))
}

function urlOf(call: unknown[]): string {
  const input = call[0] as Request | string
  return typeof input === 'string' ? input : input.url
}

describe('the generated clients', () => {
  it('send catalog reads to the catalog API origin through the given fetch', async () => {
    const send = recorder({ items: [], total: 0 })
    const { catalog } = createApiClients(config, {
      fetch: send,
    })
    await catalog.GET('/v1/collections', { params: { query: { pagesize: 1 } } })
    expect(urlOf(send.mock.calls[0]!)).toBe(
      'http://catalog.localhost:8800/v1/collections?pagesize=1',
    )
  })

  it('send engine calls under /orchestrator/ on the same origin', async () => {
    const send = recorder({ items: [] })
    const { orchestrator } = createApiClients(config, {
      fetch: send,
    })
    await orchestrator.GET('/orchestrator/flows', {})
    expect(urlOf(send.mock.calls[0]!)).toBe(
      'http://catalog.localhost:8800/orchestrator/flows',
    )
  })
})
