import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { settle } from '../../../../test/support.ts'
import ScriptChoiceRow from './ScriptChoiceRow.vue'
import type { ScriptUse } from './requests.ts'

let cleanup: (() => void) | undefined

afterEach(() => cleanup?.())

async function defaultOption(script: ScriptUse) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { gcTime: 0, retry: false } },
  })
  const wrapper = mount(ScriptChoiceRow, {
    props: { script, modelValue: { kind: 'default' } },
    global: { plugins: [[VueQueryPlugin, { queryClient }]] },
  })
  cleanup = () => {
    wrapper.unmount()
    queryClient.clear()
  }
  await settle(2)
  return wrapper.find('option[value="default"]').text()
}

describe('ScriptChoiceRow', () => {
  it('says which revision every step pins', async () => {
    expect(
      await defaultOption({
        name: 'content.geometry',
        pinned: 3,
        steps: ['a'],
      }),
    ).toBe('Pinned by the steps to revision 3')
  })

  it('does not call a script pinned when its steps differ', async () => {
    const label = await defaultOption({
      name: 'content.geometry',
      mixed: true,
      steps: ['a', 'b'],
    })
    expect(label).not.toContain('Pinned by')
    expect(label).toContain('do not all pin the same revision')
  })

  it('describes a script no step pins by what a run uses', async () => {
    expect(await defaultOption({ name: 'content.labels', steps: ['c'] })).toBe(
      'The revision a run uses: the binding pin, else the active one',
    )
  })

  it('names the script and the steps that use it', async () => {
    const queryClient = new QueryClient()
    const wrapper = mount(ScriptChoiceRow, {
      props: {
        script: { name: 'content.geometry', steps: ['a', 'b'] },
        modelValue: { kind: 'default' },
      },
      global: { plugins: [[VueQueryPlugin, { queryClient }]] },
    })
    cleanup = () => {
      wrapper.unmount()
      queryClient.clear()
    }
    await settle(2)
    expect(wrapper.find('label').text()).toBe('content.geometry')
    expect(wrapper.text()).toContain('Used by a, b')
  })
})
