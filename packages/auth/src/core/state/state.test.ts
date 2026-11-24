import { describe, expect, it, vi } from 'vitest'
import { createState, derived } from './state.ts'

describe('createState', () => {
  it('tells listeners about a change, not about the subscription or a repeat', () => {
    const state = createState(1)
    const listener = vi.fn()
    state.subscribe(listener)
    state.set(1)
    state.set(2)
    expect(listener.mock.calls).toEqual([[2]])
    expect(state.get()).toBe(2)
  })

  it('stops telling a listener that unsubscribed', () => {
    const state = createState(1)
    const listener = vi.fn()
    state.subscribe(listener)()
    state.set(2)
    expect(listener).not.toHaveBeenCalled()
  })
})

describe('derived', () => {
  it('follows one part and speaks only when that part changed', () => {
    const state = createState({ name: 'a', count: 0 })
    const name = derived(state, (value) => value.name)
    const listener = vi.fn()
    name.subscribe(listener)
    state.set({ name: 'a', count: 1 })
    state.set({ name: 'b', count: 1 })
    expect(listener.mock.calls).toEqual([['b']])
    expect(name.get()).toBe('b')
  })
})
