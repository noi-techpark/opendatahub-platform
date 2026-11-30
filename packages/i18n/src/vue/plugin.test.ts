import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { memoryStorage } from '../../test/support.ts'
import { createLocale, browserLocaleStorage } from '../core/index.ts'
import { createI18nPlugin, useLocale, useMessages } from './index.ts'

const Probe = defineComponent({
  setup() {
    const { t, template } = useMessages()
    const locale = useLocale()
    return () =>
      h('div', [
        h('p', { id: 'text' }, t('common.signIn')),
        h(
          'p',
          { id: 'named' },
          t('auth.errors.refusedDetail', { detail: 'Ada' }),
        ),
        h('p', { id: 'template' }, template('discovery.map.view.zoomToLayers')),
        h('p', { id: 'current' }, locale.current.value),
        h('button', { onClick: () => locale.set('de') }, 'de'),
      ])
  },
})

function controller(languages: string[]) {
  const storage = browserLocaleStorage(() => memoryStorage())
  return createLocale({ storage, languages, document: null })
}

describe('createI18nPlugin', () => {
  it('renders in the negotiated locale and follows set()', async () => {
    const wrapper = mount(Probe, {
      global: { plugins: [createI18nPlugin(controller(['it']))] },
    })
    expect(wrapper.get('#text').text()).toBe('Accedi')
    expect(wrapper.get('#template').text()).toBe(
      'Ingrandisci per vedere {layers}',
    )
    expect(wrapper.get('#named').text()).toBe(
      "L'accesso è stato rifiutato: Ada",
    )

    await wrapper.get('button').trigger('click')
    await nextTick()
    expect(wrapper.get('#text').text()).toBe('Anmelden')
    expect(wrapper.get('#template').text()).toBe(
      'Zoomen Sie hinein, um {layers} zu sehen',
    )
    expect(wrapper.get('#current').text()).toBe('de')
  })

  it('falls back to English for a locale without the message', () => {
    const wrapper = mount(Probe, {
      global: { plugins: [createI18nPlugin(controller(['fr']))] },
    })
    expect(wrapper.get('#text').text()).toBe('Sign in')
  })

  it('only accepts keys of the messages', () => {
    const wrapper = mount(
      defineComponent({
        setup() {
          const { t } = useMessages()
          // @ts-expect-error not a message key
          return () => h('p', t('common.nope'))
        },
      }),
      { global: { plugins: [createI18nPlugin(controller(['en']))] } },
    )
    expect(wrapper.text()).toBe('common.nope')
  })

  it('says how to install it when it is missing', () => {
    expect(() => mount(Probe)).toThrow()
  })
})
