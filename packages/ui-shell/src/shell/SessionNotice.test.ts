import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { harness } from '../../test/support.ts'
import SessionNotice from './SessionNotice.vue'

// A frame in a detached element never loads, so the check gets no answer and ends unreachable.
const holder = document.createElement('div')

beforeEach(() => {
  vi.spyOn(document.body, 'append').mockImplementation((...nodes) =>
    holder.append(...nodes),
  )
})

afterEach(() => {
  holder.replaceChildren()
  sessionStorage.clear()
  localStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

async function unreachable() {
  vi.useFakeTimers()
  const context = harness()
  const done = context.session.checkSso({ announce: true })
  await vi.waitFor(() => expect(holder.querySelector('iframe')).not.toBeNull())
  await vi.advanceTimersByTimeAsync(4_000)
  await done
  return context
}

describe('SessionNotice', () => {
  it('says the sign-in service could not be reached, with a button that asks again', async () => {
    const context = await unreachable()
    const ask = vi
      .spyOn(context.session, 'checkSso')
      .mockResolvedValue('signed-out')
    const wrapper = context.mountShell(SessionNotice)
    expect(wrapper.text()).toContain('Sign-in service unreachable')
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(ask).toHaveBeenCalledExactlyOnceWith({ announce: true })
  })

  it('shows nothing while the sign-in service answered', () => {
    const wrapper = harness().mountShell(SessionNotice)
    expect(wrapper.text()).toBe('')
  })
})
