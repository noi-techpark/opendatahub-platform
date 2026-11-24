import { createLocale } from '@opendatahub/i18n'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { appPlugins, person } from '../../test/support.ts'
import SettingsView from './SettingsView.vue'

afterEach(() => localStorage.clear())

function view(locale: string | null = null) {
  const controller = createLocale({ languages: ['en'], document: null })
  const reported = vi.fn()
  controller.signIn('user-1')
  controller.onChange(reported)
  const wrapper = mount(SettingsView, {
    global: {
      plugins: appPlugins({
        signedIn: true,
        controller,
        me: person({ locale }),
      }),
    },
  })
  return { wrapper, controller, reported }
}

describe('SettingsView', () => {
  it('shows the profile as IAM holds it', async () => {
    const { wrapper } = view()
    await flushPromises()
    const text = wrapper.text()
    expect(text).toContain('Edda Editor')
    expect(text).toContain('editor')
    expect(text).toContain('edda@example.org')
    expect(text).toContain('user-1')
  })

  it('says "not set" for a detail IAM does not hold', async () => {
    const controller = createLocale({ languages: ['en'], document: null })
    const wrapper = mount(SettingsView, {
      global: {
        plugins: appPlugins({
          signedIn: true,
          controller,
          me: person({ name: '', email: '' }),
        }),
      },
    })
    await flushPromises()
    expect(wrapper.text().match(/Not set/g)).toHaveLength(2)
  })

  it('links to the account at Keycloak for what IAM does not own', async () => {
    const { wrapper } = view()
    await flushPromises()
    const link = wrapper.get('a[href$="/realms/noi/account"]')
    expect(link.attributes('href')).toBe(
      'https://auth.example/auth/realms/noi/account',
    )
  })

  it('switches the language through the locale controller, which the shell saves to IAM', async () => {
    const { wrapper, controller, reported } = view('en')
    await flushPromises()
    await wrapper.get('select').setValue('de')
    expect(controller.get()).toBe('de')
    expect(reported).toHaveBeenCalledExactlyOnceWith('de', { signedIn: true })
  })

  it('offers to save the language shown while IAM holds none', async () => {
    const { wrapper, reported } = view(null)
    await flushPromises()
    expect(wrapper.text()).toContain(
      'Your account holds no language yet, so OpenDataHub follows your browser.',
    )
    const save = wrapper
      .findAll('button')
      .find((button) => button.text() === 'Save English to my account')!
    await save.trigger('click')
    expect(reported).toHaveBeenCalledExactlyOnceWith('en', { signedIn: true })
    expect(wrapper.text()).not.toContain('holds no language yet')
  })

  it('does not offer it when IAM holds a language', async () => {
    const { wrapper } = view('en')
    await flushPromises()
    expect(wrapper.text()).not.toContain('holds no language yet')
  })
})
