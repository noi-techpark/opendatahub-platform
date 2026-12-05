import { afterEach, describe, expect, it } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { ApiError } from '../../api/result.ts'
import ProvidersEditor from './ProvidersEditor.vue'
import {
  enterText,
  listedRows,
  pickRow,
  typeInto,
} from '@opendatahub/catalog-ui/testing/search-select'
import {
  providerDraft,
  type Errors,
  type ProviderDraft,
} from '../../catalog/forms.ts'

const registry = [
  { id: 'sta', name: 'STA' },
  { id: 'noi-techpark', name: 'NOI Techpark' },
]

let wrapper: VueWrapper | undefined

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

function mountEditor(
  names: string[],
  errors: Errors = {},
  known: { registry?: typeof registry; registryError?: Error } = { registry },
) {
  const providers = ref<ProviderDraft[]>(
    names.map((name) => ({ ...providerDraft(), provider: { name } })),
  )
  const loaded = ref(known.registry)
  const failed = ref(known.registryError)
  let retries = 0
  const host = defineComponent({
    setup: () => () =>
      h(ProvidersEditor, {
        modelValue: providers.value,
        'onUpdate:modelValue': (value: ProviderDraft[]) => {
          providers.value = value
        },
        errors,
        registry: loaded.value,
        registryError: failed.value,
        onRetryRegistry: () => {
          retries += 1
        },
      }),
  })
  wrapper = mount(host, {
    attachTo: document.body,
  })
  return { wrapper, providers, loaded, failed, retries: () => retries }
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
      'Provider',
      'Technical provider',
      'License',
      'Closed',
      'Request access',
      'Order and removal',
    ])
    expect(rows(wrapper)).toHaveLength(3)
    const name = byLabel(wrapper, 'Provider of entry 3')
    expect((name.element as HTMLInputElement).value).toBe('IDM')
    for (const label of [
      'Technical provider of entry 3',
      'License of entry 3',
      'Request access of entry 3',
    ])
      expect(byLabel(wrapper, label).exists()).toBe(true)
    expect(checkbox(wrapper, 'Closed data of entry 3').exists()).toBe(true)
  })

  it('states each column hint once and links every cell to it', () => {
    const { wrapper } = mountEditor(['LTS', 'STA'])
    expect(wrapper.text().match(/SPDX id/g)).toHaveLength(1)
    const hint = wrapper.findAll('dd').find((item) => /SPDX/.test(item.text()))!
    for (const row of [1, 2])
      expect(
        byLabel(wrapper, `License of entry ${row}`).attributes(
          'aria-describedby',
        ),
      ).toBe(hint.attributes('id'))
  })

  it('shows a cell error inline only for the invalid cell', () => {
    const draftErrors: Errors = {
      'providers.1.provider': {
        key: 'backoffice.catalog.validation.providerDuplicate',
      },
      'providers.1.accessRequest': {
        key: 'backoffice.catalog.validation.accessRequest',
      },
    }
    const { wrapper } = mountEditor(['LTS', 'LTS'], draftErrors)
    const first = byLabel(wrapper, 'Provider of entry 1')
    const second = byLabel(wrapper, 'Provider of entry 2')
    expect(first.attributes('aria-invalid')).toBeUndefined()
    expect(second.attributes('aria-invalid')).toBe('true')
    const errorId = second.attributes('aria-describedby')!.split(' ')[1]!
    expect(wrapper.find(`#${CSS.escape(errorId)}`).text()).toBe(
      'Another entry names this provider.',
    )
    expect(rows(wrapper)[0]!.text()).not.toContain('Another entry')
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
    expect(providers.value.map((item) => item.provider.name)).toEqual([
      'LTS',
      'IDM',
      'STA',
    ])
    expect(document.activeElement).toBe(
      wrapper.find('[aria-label="Move IDM up"]').element,
    )
    await wrapper.find('[aria-label="Move IDM up"]').trigger('click')
    await flushPromises()
    expect(providers.value[0]!.provider.name).toBe('IDM')
    expect(document.activeElement).toBe(
      wrapper.find('[aria-label="Move IDM down"]').element,
    )
  })

  it('adds a row focused on its provider and removes rows down to the last one', async () => {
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
      byLabel(wrapper, 'Provider of entry 2').element,
    )
    await wrapper.find('[aria-label="Remove LTS"]').trigger('click')
    await flushPromises()
    expect(providers.value).toHaveLength(1)
    expect(providers.value[0]!.provider.name).toBe('')
    expect(document.activeElement).toBe(add.element)
    expect(
      wrapper.find('[aria-label="Remove entry 1"]').attributes(),
    ).toHaveProperty('disabled')
  })

  it('edits the closed flag and texts in place', async () => {
    const { wrapper, providers } = mountEditor(['LTS'])
    await checkbox(wrapper, 'Closed data of entry 1').setValue(true)
    await byLabel(wrapper, 'Request access of entry 1').setValue(
      'mailto:data@example.com',
    )
    expect(providers.value[0]).toMatchObject({
      closed: true,
      accessRequest: 'mailto:data@example.com',
    })
  })

  it('offers the registry, links a registered name and keeps other text as free text', async () => {
    const { wrapper, providers } = mountEditor([''])
    const field = byLabel(wrapper, 'Provider of entry 1')
    expect(field.attributes('role')).toBe('combobox')
    await typeInto(field, 't')
    expect(listedRows()).toEqual([
      'Use “t”',
      'STAsta',
      'NOI Techparknoi-techpark',
    ])
    await typeInto(field, 'noi techpark')
    // Text that differs from a label only in case stays typed text; the editor still links it.
    expect(listedRows()).toEqual([
      'Use “noi techpark”',
      'NOI Techparknoi-techpark',
    ])
    await enterText(field, 'noi techpark')
    expect(providers.value[0]!.provider).toEqual({
      name: 'NOI Techpark',
      id: 'noi-techpark',
    })
    expect(rows(wrapper)[0]!.text()).not.toContain('Not registered')
    expect(rows(wrapper)[0]!.text()).toContain('Registered: noi-techpark')
    const technical = byLabel(wrapper, 'Technical provider of entry 1')
    await typeInto(technical, 'Entur')
    expect(listedRows()).toEqual(['Use “Entur”'])
    await pickRow({ custom: true })
    expect(providers.value[0]!.technicalProvider).toEqual({ name: 'Entur' })
    expect(rows(wrapper)[0]!.text()).toContain(
      'Not registered: no provider page.',
    )
  })

  it('links a provider picked from the list', async () => {
    const { wrapper, providers } = mountEditor([''])
    await typeInto(byLabel(wrapper, 'Provider of entry 1'), 'st')
    await pickRow('id:sta')
    expect(providers.value[0]!.provider).toEqual({ name: 'STA', id: 'sta' })
  })

  it('shows a linked provider by its name before the registry arrives', () => {
    const { wrapper } = mountEditor([], {}, {})
    expect(wrapper.text()).toContain('Loading the registered providers')
    wrapper.unmount()
    const linked = ref<ProviderDraft[]>([
      { ...providerDraft(), provider: { name: 'STA', id: 'sta' } },
    ])
    const editor = mount(ProvidersEditor, {
      props: { modelValue: linked.value, errors: {} },
      attachTo: document.body,
    })
    const field = editor.get('input[role="combobox"]')
    expect((field.element as HTMLInputElement).value).toBe('STA')
    editor.unmount()
  })

  it('says nothing about registration while the registry loads, and links what was typed once it arrives', async () => {
    const { wrapper, providers, loaded } = mountEditor(
      ['Some operator'],
      {},
      {},
    )
    expect(wrapper.text()).not.toContain('Not registered')
    expect(wrapper.text()).toContain('Loading the registered providers')
    await enterText(byLabel(wrapper, 'Provider of entry 1'), 'sta')
    expect(providers.value[0]!.provider).toEqual({ name: 'sta' })
    loaded.value = registry
    await flushPromises()
    expect(providers.value[0]!.provider).toEqual({ name: 'sta', id: 'sta' })
    expect(wrapper.text()).not.toContain('Loading the registered providers')
  })

  it('shows why the registry failed, with a retry', async () => {
    const { wrapper, retries } = mountEditor(
      ['A'],
      {},
      {
        registryError: new ApiError(503, 'Network down'),
      },
    )
    expect(wrapper.text()).toContain('Network down')
    const retry = wrapper
      .findAll('button')
      .find((button) => button.text() === 'Try again')!
    await retry.trigger('click')
    expect(retries()).toBe(1)
  })

  it('tells providers of the same name apart by the id the picker adds', async () => {
    const shared = [...registry, { id: 'sta-2', name: 'STA' }]
    const { wrapper, providers } = mountEditor([''], {}, { registry: shared })
    const field = byLabel(wrapper, 'Provider of entry 1')
    await typeInto(field, 'sta')
    expect(listedRows()).toEqual([
      'Use “sta”',
      'STA (sta)sta',
      'STA (sta-2)sta-2',
    ])
    await enterText(field, 'STA')
    expect(providers.value[0]!.provider).toEqual({ name: 'STA' })
    await enterText(field, 'STA (sta-2)')
    expect(providers.value[0]!.provider).toEqual({ name: 'STA', id: 'sta-2' })
  })
})
