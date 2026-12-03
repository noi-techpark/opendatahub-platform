import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { edda, harness, type Harness } from '../../test/support.ts'
import { useDisplayName } from './use-display-name.ts'

afterEach(() => {
  vi.useRealTimers()
  localStorage.clear()
  sessionStorage.clear()
})

function named(context: Harness, wait: number) {
  let name!: ReturnType<typeof useDisplayName>
  context.mountShell(
    defineComponent({
      setup() {
        name = useDisplayName(wait)
        return () => h('p', name.value)
      },
    }),
  )
  return () => name.value
}

describe('useDisplayName', () => {
  it('is empty until IAM has answered after a sign-in, then IAM’s name, never the username in between', async () => {
    const context = harness()
    const answer = context.network.getMockImplementation()!
    let release!: () => void
    const held = new Promise<void>((resolve) => (release = resolve))
    context.network.mockImplementation(async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input))
      if (url.pathname === '/v1/me') await held
      return answer(input, init)
    })
    const name = named(context, 4_000)
    await context.signInAs(edda)
    expect(name()).toBe('')
    release()
    await vi.waitFor(() => expect(name()).toBe('Edda Editor'))
  })

  it('settles for the username when IAM is later than the wait', async () => {
    const context = harness()
    const answer = context.network.getMockImplementation()!
    context.network.mockImplementation((input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input))
      return url.pathname === '/v1/me'
        ? new Promise<Response>(() => {})
        : answer(input, init)
    })
    const name = named(context, 30)
    await context.signInAs(edda)
    expect(name()).toBe('')
    await vi.waitFor(() => expect(name()).toBe('editor'))
  })
})
