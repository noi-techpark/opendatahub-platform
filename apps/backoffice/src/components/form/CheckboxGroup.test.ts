import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import CheckboxGroup from './CheckboxGroup.vue'

const options = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
]

function mountGroup(props: Record<string, unknown> = {}) {
  return mount(CheckboxGroup, {
    props: {
      modelValue: [],
      legend: 'Letters',
      options,
      ...props,
    },
  })
}

describe('checkbox group', () => {
  it('is a fieldset named by its legend, with a box per option', () => {
    const wrapper = mountGroup()
    expect(wrapper.find('fieldset').exists()).toBe(true)
    expect(wrapper.find('legend').text()).toContain('Letters')
    expect(wrapper.findAll('input[type="checkbox"]')).toHaveLength(2)
  })

  it('marks an optional group by its legend and an ordinary one not at all', () => {
    expect(mountGroup({ optional: true }).find('legend').text()).toContain(
      'optional',
    )
    expect(mountGroup().find('legend').text()).not.toContain('optional')
  })

  it('describes the group by its hint and its error, which is announced', () => {
    const wrapper = mountGroup({ hint: 'Pick some.', error: 'Pick one.' })
    const ids = wrapper.find('fieldset').attributes('aria-describedby')!
    const described = ids.split(' ').map((id) => wrapper.find(`#${id}`).text())
    expect(described).toEqual(['Pick some.', 'Pick one.'])
    expect(wrapper.find('[role="alert"]').text()).toContain('Pick one.')
  })

  it('writes a keyed error in the language of the messages', () => {
    const wrapper = mountGroup({
      error: { key: 'backoffice.catalog.validation.categoriesRequired' },
    })
    expect(wrapper.text()).toContain('Choose at least one category.')
  })

  it('toggles values in the model, in the order they were chosen', async () => {
    const wrapper = mountGroup({ modelValue: ['b'] })
    await wrapper.findAll('input')[0]!.setValue(true)
    expect(wrapper.emitted('update:modelValue')![0]).toEqual([['b', 'a']])
  })

  it('takes a value out of the model', async () => {
    const wrapper = mountGroup({ modelValue: ['a', 'b'] })
    await wrapper.findAll('input')[1]!.setValue(false)
    expect(wrapper.emitted('update:modelValue')![0]).toEqual([['a']])
  })
})
