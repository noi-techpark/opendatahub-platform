import { flushPromises } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { fakeClient, ok, problem, withComposable } from '../../test/support.ts'
import { useDistributions } from './queries.ts'

const idOf = (init: unknown) =>
  (init as { params: { path: { id: string } } }).params.path.id

describe('useDistributions', () => {
  it('reads each distribution once and keeps a failed one apart from the rest', async () => {
    const calls: string[] = []
    const client = fakeClient({
      GET: (_path, init) => {
        calls.push(idOf(init))
        return idOf(init) === 'broken'
          ? problem(403, 'closed')
          : ok({ id: idOf(init) })
      },
    })
    const ids = ref(['a', 'broken', 'b'])
    const { value } = await withComposable(client, () => useDistributions(ids))
    await flushPromises()
    expect(value.value.map((read) => read.data?.id)).toEqual([
      'a',
      undefined,
      'b',
    ])
    expect(value.value.map((read) => read.isError)).toEqual([
      false,
      true,
      false,
    ])
    expect(value.value.some((read) => read.isPending)).toBe(false)
    expect(calls.filter((id) => id === 'a')).toHaveLength(1)
  })

  it('follows a change of the list', async () => {
    const client = fakeClient({ GET: (_path, init) => ok({ id: idOf(init) }) })
    const ids = ref(['a'])
    const { value } = await withComposable(client, () => useDistributions(ids))
    await flushPromises()
    ids.value = ['a', 'b']
    await flushPromises()
    expect(value.value.map((read) => read.data?.id)).toEqual(['a', 'b'])
  })

  it('has no more than the limit in flight, and starts the next as each answer comes', async () => {
    const waiting = new Map<string, () => void>()
    const calls: string[] = []
    const client = fakeClient({
      GET: (_path, init) => {
        calls.push(idOf(init))
        return new Promise((resolve) =>
          waiting.set(idOf(init), () => resolve(ok({ id: idOf(init) }))),
        )
      },
    })
    const ids = ref(['a', 'b', 'c', 'd', 'e', 'f'])
    const { value } = await withComposable(client, () =>
      useDistributions(ids, 2),
    )
    await flushPromises()
    expect(calls).toEqual(['a', 'b'])
    expect(value.value.map((read) => read.isPending)).toEqual([
      true,
      true,
      true,
      true,
      true,
      true,
    ])
    waiting.get('a')!()
    await flushPromises()
    expect(calls).toEqual(['a', 'b', 'c'])
    expect(value.value[0]?.data?.id).toBe('a')
    expect(value.value[0]?.isPending).toBe(false)
  })
})
