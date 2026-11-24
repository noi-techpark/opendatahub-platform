import { describe, expect, it, vi } from 'vitest'
import { createResource } from './resource.ts'

describe('a resource', () => {
  it('reads once while a read is running', async () => {
    const read = vi.fn(async () => 'answer')
    const resource = createResource(read)
    await Promise.all([resource.load(), resource.load()])
    expect(read).toHaveBeenCalledOnce()
    expect(resource.status.get()).toBe('ready')
    expect(resource.ready.get()).toBe(true)
    expect(resource.data.get()).toBe('answer')
  })

  it('keeps the error of a failed read', async () => {
    const resource = createResource(async () => {
      throw new Error('IAM answered 502.')
    })
    await resource.load()
    expect(resource.status.get()).toBe('error')
    expect(resource.error.get()?.message).toBe('IAM answered 502.')
    expect(resource.data.get()).toBeNull()
  })

  it('drops an answer that arrives after a reset', async () => {
    let answer: (value: string) => void = () => {}
    const resource = createResource(
      () => new Promise<string>((resolve) => (answer = resolve)),
    )
    const loading = resource.load()
    resource.reset()
    answer('late')
    await loading
    expect(resource.data.get()).toBeNull()
    expect(resource.status.get()).toBe('idle')
  })

  it('reads again on reload only if it was ever asked to read', async () => {
    const read = vi.fn(async () => 'answer')
    const resource = createResource(read)
    await resource.reload()
    expect(read).not.toHaveBeenCalled()
    await resource.load()
    await resource.reload()
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('drops the data on invalidate but still reads again on reload', async () => {
    const read = vi.fn(async () => 'answer')
    const resource = createResource(read)
    await resource.load()
    resource.invalidate()
    expect(resource.data.get()).toBeNull()
    expect(resource.status.get()).toBe('idle')
    await resource.reload()
    expect(read).toHaveBeenCalledTimes(2)
  })
})
