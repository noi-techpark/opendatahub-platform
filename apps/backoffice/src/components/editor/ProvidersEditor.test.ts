import { afterEach, describe, expect, it } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import ProvidersEditor from './ProvidersEditor.vue'
import {
  providerDraft,
  type Errors,
  type ProviderDraft,
} from '../../catalog/forms.ts'

let wrapper: VueWrapper | undefined

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

function mountEditor(names: string[], errors: Errors = {}) {
  const providers = ref<ProviderDraft[]>(
    names.map((name) => ({ ...providerDraft(), name })),
  )
  const host = defineComponent({
    setup: () => () =>
      h(ProvidersEditor, {
        modelValue: providers.value,
        'onUpdate:modelValue': (value: ProviderDraft[]) => {
          providers.value = value
        },
        errors,
      }),
  })
  wrapper = mount(host, {
    attachTo: document.body,
  })
  return { wrapper, providers }
}

function byLabel(target: VueWrapper, text: string) {
  const label = target.findAll('label').find((item) => item.text() === text)
  if (!label) throw new Error(`No label ${text}`)
  return target.find(`#${CSS.escape(label.attributes('for')!)}`)
}

function checkbox(target: VueWrapper, text: string) {
  const label = target.findAll('label').find((item) => item.text() === text)
  if (!label) throw new Error(`No checkbox ${text}`)
  return label.find('input[type="checkbox"]')
}

function rows(target: VueWrapper) {
  return target.findAll('tbody tr')
}

describe('providers table', () => {
  it('is a table with column headers and a hidden label on every cell', () => {
    const { wrapper } = mountEditor(['LTS', 'STA', 'IDM'])
    expect(
      wrapper.findAll('thead th[scope="col"]').map((cell) => cell.text()),
    ).toEqual([
      'Name *',
      'Technical provider',
      'License',
      'Closed',
      'Request access',
      'Order and removal',
    ])
    expect(rows(wrapper)).toHaveLength(3)
    const name = byLabel(wrapper, 'Name of provider 3')
    expect((name.element as HTMLInputElement).value).toBe('IDM')
    for (const label of [
      'Technical provider of provider 3',
      'License of provider 3',
      'Request access of provider 3',
    ])
      expect(byLabel(wrapper, label).exists()).toBe(true)
    expect(checkbox(wrapper, 'Closed data of provider 3').exists()).toBe(true)
  })

  it('states each column hint once and links every cell to it', () => {
    const { wrapper } = mountEditor(['LTS', 'STA'])
    expect(wrapper.text().match(/SPDX id/g)).toHaveLength(1)
    const hint = wrapper.findAll('dd').find((item) => /SPDX/.test(item.text()))!
    for (const row of [1, 2])
      expect(
        byLabel(wrapper, `License of provider ${row}`).attributes(
          'aria-describedby',
        ),
      ).toBe(hint.attributes('id'))
  })

  it('shows a cell error inline only for the invalid cell', () => {
    const draftErrors: Errors = {
      'providers.1.name': {
        key: 'backoffice.catalog.validation.providerDuplicate',
      },
      'providers.1.accessRequest': {
        key: 'backoffice.catalog.validation.accessRequest',
      },
    }
    const { wrapper } = mountEditor(['LTS', 'LTS'], draftErrors)
    const first = byLabel(wrapper, 'Name of provider 1')
    const second = byLabel(wrapper, 'Name of provider 2')
    expect(first.attributes('aria-invalid')).toBeUndefined()
    expect(second.attributes('aria-invalid')).toBe('true')
    const errorId = second.attributes('aria-describedby')!.split(' ')[1]!
    expect(wrapper.find(`#${CSS.escape(errorId)}`).text()).toBe(
      'Another provider has this name.',
    )
    expect(rows(wrapper)[0]!.text()).not.toContain('Another provider')
    expect(rows(wrapper)[1]!.text()).toContain(
      'Enter an https URL or a mailto: address.',
    )
  })

  it('moves a row and keeps focus on the moved provider', async () => {
    const { wrapper, providers } = mountEditor(['LTS', 'STA', 'IDM'])
    const up = wrapper.find('[aria-label="Move IDM up"]')
    expect(
      wrapper.find('[aria-label="Move LTS up"]').attributes(),
    ).toHaveProperty('disabled')
    await up.trigger('click')
    await flushPromises()
    expect(providers.value.map((item) => item.name)).toEqual([
      'LTS',
      'IDM',
      'STA',
    ])
    expect(document.activeElement).toBe(
      wrapper.find('[aria-label="Move IDM up"]').element,
    )
    await wrapper.find('[aria-label="Move IDM up"]').trigger('click')
    await flushPromises()
    expect(providers.value[0]!.name).toBe('IDM')
    expect(document.activeElement).toBe(
      wrapper.find('[aria-label="Move IDM down"]').element,
    )
  })

  it('adds a row focused on its name and removes rows down to the last one', async () => {
    const { wrapper, providers } = mountEditor(['LTS'])
    expect(
      wrapper.find('[aria-label="Remove LTS"]').attributes(),
    ).toHaveProperty('disabled')
    const add = wrapper
      .findAll('button')
      .find((item) => item.text() === 'Add provider')!
    await add.trigger('click')
    await flushPromises()
    expect(rows(wrapper)).toHaveLength(2)
    expect(document.activeElement).toBe(
      byLabel(wrapper, 'Name of provider 2').element,
    )
    await wrapper.find('[aria-label="Remove LTS"]').trigger('click')
    await flushPromises()
    expect(providers.value).toHaveLength(1)
    expect(providers.value[0]!.name).toBe('')
    expect(document.activeElement).toBe(add.element)
    expect(
      wrapper.find('[aria-label="Remove provider 1"]').attributes(),
    ).toHaveProperty('disabled')
  })

  it('edits the closed flag and texts in place', async () => {
    const { wrapper, providers } = mountEditor(['LTS'])
    await checkbox(wrapper, 'Closed data of provider 1').setValue(true)
    await byLabel(wrapper, 'Request access of provider 1').setValue(
      'mailto:data@example.com',
    )
    expect(providers.value[0]).toMatchObject({
      closed: true,
      accessRequest: 'mailto:data@example.com',
    })
  })
})
