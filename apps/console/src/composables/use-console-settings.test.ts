import { IamError } from '@opendatahub/api'
import type { StoredData, UserData } from '@opendatahub/api'
import type { State } from '@opendatahub/auth'
import { useSession } from '@opendatahub/auth/vue'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { appPlugins, config, fakeIam } from '../../test/support.ts'
import { storeWidgets } from '../../test/store.ts'
import { SETTINGS_NAMESPACE } from '../settings/console-settings.ts'
import { useConsoleSettings } from './use-console-settings.ts'
import { useStoreGate } from './use-store-gate.ts'

/** A call to IAM held open until the test answers it. */
function held<T>() {
  let answer!: (value: T) => void
  let fail!: (error: unknown) => void
  const promise = new Promise<T>((resolve, reject) => {
    answer = resolve
    fail = reject
  })
  return { promise, answer, fail }
}

const stored = (data: UserData, version: string): StoredData => ({
  data,
  version,
})

/** IAM as the session's bearer sees it: each person their own namespace and version. */
function iamOf(people: Record<string, StoredData | undefined>) {
  let person = 'user-1'
  const iam = fakeIam({
    getData: vi.fn(async () => people[person]),
    putData: vi.fn(async (_namespace: string, data: UserData) =>
      stored(data, '"next"'),
    ),
  })
  return { iam, as: (next: string) => (person = next) }
}

function app(iam: ReturnType<typeof fakeIam>) {
  let settings!: ReturnType<typeof useConsoleSettings>
  let gate!: ReturnType<typeof useStoreGate>
  let subject!: State<string>
  const wrapper = mount(
    defineComponent({
      setup() {
        subject = useSession().subject as State<string>
        gate = useStoreGate()
        settings = useConsoleSettings()
        return () => null
      },
    }),
    {
      global: {
        plugins: appPlugins({
          signedIn: true,
          config: { ...config, storeWidgets },
          iam,
        }),
      },
    },
  )
  return {
    wrapper,
    get settings() {
      return settings
    },
    get gate() {
      return gate
    },
    signInAs: (person: string) => subject.set(person),
  }
}

const on = (version = '"7"', extra: UserData = {}) =>
  stored({ schema: 1, updatedAt: 'x', storeWidgets: true, ...extra }, version)
const off = (version = '"7"') =>
  stored({ schema: 1, updatedAt: 'x', storeWidgets: false }, version)

afterEach(() => vi.restoreAllMocks())

describe('useConsoleSettings', () => {
  it('keeps the keys it does not know when it writes', async () => {
    const { iam } = iamOf({ 'user-1': on('"7"', { theme: 'dark' }) })
    const { settings } = app(iam)
    await flushPromises()
    await settings.save({ storeWidgets: false })
    expect(iam.putData).toHaveBeenCalledWith(
      SETTINGS_NAMESPACE,
      expect.objectContaining({ theme: 'dark', storeWidgets: false }),
      { ifMatch: '"7"' },
    )
  })

  it("on a conflict writes only the person's change over what it read again, with that version", async () => {
    const { iam } = iamOf({ 'user-1': off('"7"') })
    const { settings } = app(iam)
    await flushPromises()
    vi.mocked(iam.getData).mockResolvedValueOnce(
      stored(
        { schema: 1, updatedAt: 'y', storeWidgets: false, theme: 'light' },
        '"8"',
      ),
    )
    vi.mocked(iam.putData).mockRejectedValueOnce(
      new IamError(412, 'precondition_failed', 'stale'),
    )
    expect(await settings.save({ storeWidgets: true })).toBe(true)
    expect(iam.putData).toHaveBeenLastCalledWith(
      SETTINGS_NAMESPACE,
      expect.objectContaining({ storeWidgets: true, theme: 'light' }),
      { ifMatch: '"8"' },
    )
  })

  it('drops a write that comes back after another person signed in, and reads theirs', async () => {
    const { iam, as } = iamOf({ 'user-1': off(), 'user-2': off('"2"') })
    const view = app(iam)
    await flushPromises()
    const write = held<StoredData>()
    vi.mocked(iam.putData).mockReturnValueOnce(write.promise)
    const saving = view.settings.save({ storeWidgets: true })
    as('user-2')
    view.signInAs('user-2')
    await flushPromises()
    write.answer(on('"9"'))
    expect(await saving).toBe(false)
    expect(view.gate.state.value).toBe('opted-out')
    expect(view.settings.saving.value).toBe(false)
  })

  it("never writes one person's change into another's settings after a conflict", async () => {
    const { iam, as } = iamOf({ 'user-1': off(), 'user-2': off('"2"') })
    const view = app(iam)
    await flushPromises()
    const write = held<StoredData>()
    vi.mocked(iam.putData).mockReturnValueOnce(write.promise)
    const saving = view.settings.save({ storeWidgets: true })
    as('user-2')
    view.signInAs('user-2')
    write.fail(new IamError(412, 'precondition_failed', 'stale'))
    expect(await saving).toBe(false)
    await flushPromises()
    expect(iam.putData).toHaveBeenCalledTimes(1)
    expect(view.gate.state.value).toBe('opted-out')
  })

  it("drops a read of the first person that comes back after the second's", async () => {
    const { iam } = iamOf({})
    const first = held<StoredData | undefined>()
    vi.mocked(iam.getData)
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(off('"2"'))
    const view = app(iam)
    view.signInAs('user-2')
    await flushPromises()
    first.answer(on())
    await flushPromises()
    expect(view.gate.state.value).toBe('opted-out')
  })

  it('reads the opt-in again when the page comes back into view, quietly', async () => {
    const { iam } = iamOf({ 'user-1': on() })
    const view = app(iam)
    await flushPromises()
    expect(view.gate.state.value).toBe('on')
    vi.mocked(iam.getData).mockResolvedValueOnce(off('"8"'))
    window.dispatchEvent(new Event('focus'))
    expect(view.gate.state.value).toBe('on')
    await flushPromises()
    expect(view.gate.state.value).toBe('opted-out')

    vi.mocked(iam.getData).mockResolvedValueOnce(on('"9"'))
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect(view.gate.state.value).toBe('on')
  })

  it('keeps what it knows when a read on return fails, and stops listening once unmounted', async () => {
    const { iam } = iamOf({ 'user-1': on() })
    const view = app(iam)
    await flushPromises()
    vi.mocked(iam.getData).mockRejectedValueOnce(new Error('offline'))
    window.dispatchEvent(new Event('focus'))
    await flushPromises()
    expect(view.gate.state.value).toBe('on')
    view.wrapper.unmount()
    const reads = vi.mocked(iam.getData).mock.calls.length
    window.dispatchEvent(new Event('focus'))
    await flushPromises()
    expect(iam.getData).toHaveBeenCalledTimes(reads)
  })
})
