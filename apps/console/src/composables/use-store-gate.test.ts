import type { State } from '@opendatahub/auth'
import { useSession } from '@opendatahub/auth/vue'
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { appPlugins, config, fakeIam } from '../../test/support.ts'
import { storeWidgets, withOptIn } from '../../test/store.ts'
import { useStoreGate } from './use-store-gate.ts'

async function gateOf(options: {
  deployment: boolean
  optedIn: boolean
  signedIn?: boolean
  getData?: ReturnType<typeof vi.fn>
}) {
  let gate!: ReturnType<typeof useStoreGate>
  let subject!: State<string>
  const iam = fakeIam({
    getData: options.getData ?? withOptIn(options.optedIn),
  })
  mount(
    defineComponent({
      setup() {
        gate = useStoreGate()
        subject = useSession().subject as State<string>
        return () => null
      },
    }),
    {
      global: {
        plugins: appPlugins({
          signedIn: options.signedIn ?? true,
          config: options.deployment ? { ...config, storeWidgets } : config,
          iam,
        }),
      },
    },
  )
  await flushPromises()
  return { gate, iam, signInAs: (person: string) => subject.set(person) }
}

describe('useStoreGate', () => {
  it.each([
    { deployment: false, optedIn: false, state: 'off' },
    { deployment: false, optedIn: true, state: 'off' },
    { deployment: true, optedIn: false, state: 'opted-out' },
    { deployment: true, optedIn: true, state: 'on' },
  ])(
    'is $state with the switch on: $deployment and the opt-in: $optedIn',
    async ({ deployment, optedIn, state }) => {
      const { gate } = await gateOf({ deployment, optedIn })
      expect(gate.state.value).toBe(state)
      expect(gate.allowed.value).toBe(state === 'on')
      expect(gate.browseUrl.value).toBe(
        state === 'on' ? storeWidgets.storeUrl : undefined,
      )
    },
  )

  it('reads no setting of the person while the switch is off', async () => {
    const { iam } = await gateOf({ deployment: false, optedIn: true })
    expect(iam.getData).not.toHaveBeenCalled()
  })

  it('runs nothing for a person whose setting cannot be read, and reads it again on retry', async () => {
    const getData = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementation(withOptIn(true))
    const { gate } = await gateOf({ deployment: true, optedIn: true, getData })
    expect(gate.state.value).toBe('unreadable')
    await gate.retry()
    expect(gate.state.value).toBe('on')
  })

  it('takes a document without an explicit true as not opted in', async () => {
    const { gate } = await gateOf({
      deployment: true,
      optedIn: true,
      getData: vi.fn(async () => ({
        data: { storeWidgets: 'yes' },
        version: '"1"',
      })),
    })
    expect(gate.state.value).toBe('opted-out')
  })

  it("follows a change of person: checking, then that person's opt-in", async () => {
    let answerSecond!: (value: unknown) => void
    const getData = vi
      .fn()
      .mockResolvedValueOnce({
        data: { schema: 1, updatedAt: 'x', storeWidgets: true },
        version: '"1"',
      })
      .mockReturnValueOnce(new Promise((resolve) => (answerSecond = resolve)))
    const { gate, signInAs } = await gateOf({
      deployment: true,
      optedIn: true,
      getData,
    })
    expect(gate.state.value).toBe('on')
    signInAs('user-2')
    await nextTick()
    expect(gate.state.value).toBe('checking')
    expect(gate.allowed.value).toBe(false)
    answerSecond({
      data: { schema: 1, updatedAt: 'x', storeWidgets: false },
      version: '"2"',
    })
    await flushPromises()
    expect(gate.state.value).toBe('opted-out')
  })
})
