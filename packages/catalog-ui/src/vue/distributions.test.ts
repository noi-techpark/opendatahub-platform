import { flushPromises } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { fakeClient, ok, problem, withComposable } from '../../test/support.ts'
import { useDistributions } from './queries.ts'

describe('useDistributions', () => {
  it('reads each distribution once and keeps a failed one apart from the rest', async () => {
    const calls: string[] = []
    const client = fakeClient({
      GET: (_path, init) => {
        const id = (init as { params: { path: { id: string } } }).params.path.id
        calls.push(id)
        return id === 'broken' ? problem(403, 'closed') : ok({ id })
      },
    })
    const ids = ref(['a', 'broken', 'b'])
    const { value } = await withComposable(client, () => useDistributions(ids))
    await flushPromises()
    expect(value.value.map((query) => query.data?.id)).toEqual([
      'a',
      undefined,
      'b',
    ])
    expect(value.value[1]?.isError).toBe(true)
    expect(calls.filter((id) => id === 'a')).toHaveLength(1)
  })

  it('follows a change of the list', async () => {
    const client = fakeClient({
      GET: (_path, init) =>
        ok({
          id: (init as { params: { path: { id: string } } }).params.path.id,
        }),
    })
    const ids = ref(['a'])
    const { value } = await withComposable(client, () => useDistributions(ids))
    await flushPromises()
    ids.value = ['a', 'b']
    await flushPromises()
    expect(value.value.map((query) => query.data?.id)).toEqual(['a', 'b'])
  })
})
