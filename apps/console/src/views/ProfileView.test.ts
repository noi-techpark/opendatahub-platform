import { createLocale } from '@opendatahub/i18n'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { appPlugins, person } from '../../test/support.ts'
import ProfileView from './ProfileView.vue'

afterEach(() => localStorage.clear())

function view(locale: string | null = null) {
  const controller = createLocale({ languages: ['en'], document: null })
  const reported = vi.fn()
  controller.signIn('user-1')
  controller.onChange(reported)
  const wrapper = mount(ProfileView, {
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

function field(wrapper: ReturnType<typeof view>['wrapper'], label: string) {
  const id = wrapper
    .findAll('label')
    .find((candidate) => candidate.text() === label)!
    .attributes('for')!
  return wrapper.get(`[id="${id}"]`).element as HTMLInputElement
}

describe('ProfileView', () => {
  it('shows the profile as IAM holds it, read-only', async () => {
    const { wrapper } = view()
    await flushPromises()
    expect(field(wrapper, 'Full name').value).toBe('Edda Editor')
    expect(field(wrapper, 'Email').value).toBe('edda@example.org')
    expect(field(wrapper, 'Username').value).toBe('editor')
    expect(field(wrapper, 'User ID').value).toBe('user-1')
    for (const label of ['Full name', 'Email', 'Username', 'User ID']) {
      expect(field(wrapper, label).readOnly).toBe(true)
    }
  })

  it('shows no field IAM does not hold, and nothing marked later', async () => {
    const { wrapper } = view()
    await flushPromises()
    const text = wrapper.text()
    expect(text).not.toMatch(/company|role|newsletter|delete|later/i)
    expect(wrapper.findAll('button[disabled], input[disabled]')).toHaveLength(0)
  })

  it('links to the account at Keycloak for what IAM does not own', async () => {
    const { wrapper } = view()
    await flushPromises()
    expect(
      wrapper.get('a[href$="/realms/noi/account"]').attributes('href'),
    ).toBe('https://auth.example/auth/realms/noi/account')
  })

  it('switches the language through the locale controller, which the shell saves to IAM', async () => {
    const { wrapper, controller, reported } = view('en')
    await flushPromises()
    const select = wrapper.find('select:not([disabled])')
    await select.setValue('de')
    expect(controller.get()).toBe('de')
    expect(reported).toHaveBeenCalledExactlyOnceWith('de', { signedIn: true })
  })

  it('offers to save the language shown while IAM holds none', async () => {
    const { wrapper, reported } = view(null)
    await flushPromises()
    expect(wrapper.text()).toContain(
      'Your account holds no language yet, so Open Data Hub follows your browser.',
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
