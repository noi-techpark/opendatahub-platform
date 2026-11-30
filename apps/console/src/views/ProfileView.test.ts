import { IamError, type IamClient, type Me } from '@opendatahub/api'
import { createLocale } from '@opendatahub/i18n'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { appPlugins, fakeIam, person } from '../../test/support.ts'
import ProfileView from './ProfileView.vue'

afterEach(() => localStorage.clear())

function view(
  locale: string | null = null,
  options: { iam?: IamClient; me?: Partial<Me> } = {},
) {
  const controller = createLocale({ languages: ['en'], document: null })
  const reported = vi.fn()
  controller.signIn('user-1')
  controller.onChange(reported)
  const wrapper = mount(ProfileView, {
    global: {
      plugins: appPlugins({
        signedIn: true,
        controller,
        me: person({ locale, ...options.me }),
        ...(options.iam ? { iam: options.iam } : {}),
      }),
    },
  })
  return { wrapper, controller, reported }
}

type Wrapper = ReturnType<typeof view>['wrapper']

/** The input of a label, searched in the whole page or in one section of it. */
function field(wrapper: Wrapper, label: string, section?: string) {
  const scope = section
    ? wrapper.get(`section[aria-labelledby="${section}"]`)
    : wrapper
  const id = scope
    .findAll('label')
    .find((candidate) => candidate.text() === label)!
    .attributes('for')!
  return scope.get(`[id="${id}"]`)
}

const input = (...args: Parameters<typeof field>) =>
  field(...args).element as HTMLInputElement

function button(wrapper: Pick<Wrapper, 'findAll'>, name: string) {
  return wrapper
    .findAll('button')
    .find((candidate) => candidate.text() === name)!
}

const submit = (wrapper: Wrapper, section: string) =>
  wrapper.get(`section[aria-labelledby="${section}"] form`).trigger('submit')

function problem(status: number, error: string, message = 'IAM text') {
  return new IamError(status, error, message)
}

describe('ProfileView', () => {
  it('shows the profile as IAM holds it: the names to edit, the account fixed', async () => {
    const { wrapper } = view()
    await flushPromises()
    expect(input(wrapper, 'First name').value).toBe('Edda')
    expect(input(wrapper, 'Last name').value).toBe('Editor')
    expect(wrapper.get('[data-testid="current-email"]').text()).toBe(
      'edda@example.org',
    )
    expect(input(wrapper, 'Username').value).toBe('editor')
    expect(input(wrapper, 'User ID').value).toBe('user-1')
    for (const label of ['Username', 'User ID']) {
      expect(input(wrapper, label).readOnly).toBe(true)
    }
    for (const label of ['First name', 'Last name']) {
      expect(input(wrapper, label).readOnly).toBe(false)
    }
  })

  it('shows no field IAM does not hold, and nothing marked later', async () => {
    const { wrapper } = view()
    await flushPromises()
    const text = wrapper.text()
    expect(text).not.toMatch(/company|role|newsletter|delete|later/i)
    expect(wrapper.findAll('input[disabled]')).toHaveLength(0)
    expect(
      wrapper.findAll('button[disabled]').map((candidate) => candidate.text()),
    ).toEqual(['Save name'])
  })

  it('links nowhere outside the console: the sign-in backend is not named', async () => {
    const { wrapper } = view()
    await flushPromises()
    expect(wrapper.findAll('a[href]')).toHaveLength(0)
    expect(wrapper.text()).not.toMatch(/keycloak/i)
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

  describe('the name', () => {
    it('sends only the name that changed, then reads the profile again', async () => {
      const iam = fakeIam()
      const { wrapper } = view(null, { iam })
      await flushPromises()
      expect(button(wrapper, 'Save name').attributes('disabled')).toBeDefined()
      await field(wrapper, 'First name').setValue('  Edna ')
      await submit(wrapper, 'name')
      await flushPromises()
      expect(iam.changeName).toHaveBeenCalledExactlyOnceWith({
        firstName: 'Edna',
      })
      expect(wrapper.text()).toContain('Your name was saved.')
    })

    it('refuses an empty name without asking IAM', async () => {
      const iam = fakeIam()
      const { wrapper } = view(null, { iam })
      await flushPromises()
      await field(wrapper, 'Last name').setValue('  ')
      await submit(wrapper, 'name')
      await flushPromises()
      expect(iam.changeName).not.toHaveBeenCalled()
      expect(wrapper.text()).toContain('A name has 1 to 100 characters')
    })

    it('says so when IAM refuses', async () => {
      const iam = fakeIam({
        changeName: vi.fn(async () => {
          throw problem(400, 'invalid_name')
        }),
      })
      const { wrapper } = view(null, { iam })
      await flushPromises()
      await field(wrapper, 'First name').setValue('Edna')
      await submit(wrapper, 'name')
      await flushPromises()
      expect(wrapper.text()).toContain('A name has 1 to 100 characters')
      expect(wrapper.text()).not.toContain('Your name was saved.')
    })
  })

  describe('the email address', () => {
    it('marks a verified address, and asks nothing of it', async () => {
      const { wrapper } = view()
      await flushPromises()
      const section = wrapper.get('section[aria-labelledby="email"]')
      expect(section.text()).toContain('Verified')
      expect(section.text()).not.toContain('not been verified')
    })

    it('asks for the new address and the current password, and says the address changes when the link is followed', async () => {
      const iam = fakeIam()
      const { wrapper } = view(null, { iam })
      await flushPromises()
      const section = wrapper.get('section[aria-labelledby="email"]')
      expect(section.text()).toContain(
        'Your address stays as it is until you follow the link we send to the new one',
      )
      await field(wrapper, 'New email address', 'email').setValue(
        ' new@example.org ',
      )
      await field(wrapper, 'Current password', 'email').setValue('secret')
      await submit(wrapper, 'email')
      await flushPromises()
      expect(iam.changeEmail).toHaveBeenCalledExactlyOnceWith({
        email: 'new@example.org',
        currentPassword: 'secret',
      })
      expect(section.text()).toContain(
        'We sent a link to new@example.org. Follow it to confirm the change; until then your address stays edda@example.org.',
      )
      expect(input(wrapper, 'New email address', 'email').value).toBe('')
      expect(input(wrapper, 'Current password', 'email').value).toBe('')
    })

    it('asks for both fields before it asks IAM', async () => {
      const iam = fakeIam()
      const { wrapper } = view(null, { iam })
      await flushPromises()
      const section = wrapper.get('section[aria-labelledby="email"]')
      await submit(wrapper, 'email')
      expect(section.findAll('[role="alert"]')).toHaveLength(2)
      expect(iam.changeEmail).not.toHaveBeenCalled()
    })

    it('shows a wrong password under the password and keeps the address typed', async () => {
      const iam = fakeIam({
        changeEmail: vi.fn(async () => {
          throw problem(400, 'invalid_current_password')
        }),
      })
      const { wrapper } = view(null, { iam })
      await flushPromises()
      const section = wrapper.get('section[aria-labelledby="email"]')
      await field(wrapper, 'New email address', 'email').setValue(
        'new@example.org',
      )
      await field(wrapper, 'Current password', 'email').setValue('nope')
      await submit(wrapper, 'email')
      await flushPromises()
      expect(section.get('[role="alert"]').text()).toBe(
        'That is not your current password.',
      )
      expect(input(wrapper, 'New email address', 'email').value).toBe(
        'new@example.org',
      )
    })

    it('says nothing was changed when no mail can be sent', async () => {
      const iam = fakeIam({
        changeEmail: vi.fn(async () => {
          throw problem(503, 'mail_unavailable')
        }),
      })
      const { wrapper } = view(null, { iam })
      await flushPromises()
      const section = wrapper.get('section[aria-labelledby="email"]')
      await field(wrapper, 'New email address', 'email').setValue(
        'new@example.org',
      )
      await field(wrapper, 'Current password', 'email').setValue('secret')
      await submit(wrapper, 'email')
      await flushPromises()
      expect(section.text()).toContain('nothing was changed')
    })

    it('marks an unverified address and says how to verify it', async () => {
      const { wrapper } = view(null, { me: { emailVerified: false } })
      await flushPromises()
      const section = wrapper.get('section[aria-labelledby="email"]')
      expect(section.text()).toContain('Not verified')
      expect(section.text()).toContain('This address has not been verified.')
      expect(
        section
          .findAll('button')
          .map((b) => b.text())
          .filter(Boolean),
      ).toEqual(['Change email address'])
    })
  })

  describe('the password', () => {
    async function fill(
      wrapper: Wrapper,
      current: string,
      next: string,
      again = next,
    ) {
      const section = 'password'
      await field(wrapper, 'Current password', section).setValue(current)
      await field(wrapper, 'New password', section).setValue(next)
      await field(wrapper, 'Confirm new password', section).setValue(again)
      await submit(wrapper, section)
      await flushPromises()
    }

    it('sends the current and the new password, then empties the form', async () => {
      const iam = fakeIam()
      const { wrapper } = view(null, { iam })
      await flushPromises()
      await fill(wrapper, 'old', 'a-new-password')
      expect(iam.changePassword).toHaveBeenCalledExactlyOnceWith({
        currentPassword: 'old',
        newPassword: 'a-new-password',
      })
      expect(wrapper.text()).toContain(
        'Your password was changed. Your other sign-ins were ended. Your API tokens still work; revoke them under Credentials & tokens if needed.',
      )
      for (const label of [
        'Current password',
        'New password',
        'Confirm new password',
      ]) {
        expect(input(wrapper, label, 'password').value).toBe('')
      }
    })

    it('says when the other sign-ins could not be ended', async () => {
      const iam = fakeIam({
        changePassword: vi.fn(async () => ({ otherSessionsEnded: false })),
      })
      const { wrapper } = view(null, { iam })
      await flushPromises()
      await fill(wrapper, 'old', 'a-new-password')
      const text = wrapper.get('section[aria-labelledby="password"]').text()
      expect(text).toContain('we could not end your other sign-ins')
      expect(text).toContain('Your API tokens still work')
    })

    it('does not ask IAM when the two new passwords differ, or when nothing changed', async () => {
      const iam = fakeIam()
      const { wrapper } = view(null, { iam })
      await flushPromises()
      await fill(wrapper, 'old', 'a-new-password', 'another')
      expect(wrapper.text()).toContain(
        'The two new passwords are not the same.',
      )
      await fill(wrapper, 'old', 'old')
      expect(wrapper.text()).toContain(
        'Choose a password different from the current one.',
      )
      expect(iam.changePassword).not.toHaveBeenCalled()
    })

    it('shows the backend explanation of a refused password beside our message', async () => {
      const iam = fakeIam({
        changePassword: vi.fn(async () => {
          throw problem(
            400,
            'password_policy',
            'Invalid password: minimum length 12.',
          )
        }),
      })
      const { wrapper } = view(null, { iam })
      await flushPromises()
      await fill(wrapper, 'old', 'short')
      const section = wrapper.get('section[aria-labelledby="password"]')
      expect(section.text()).toContain(
        'The new password does not meet the requirements: Invalid password: minimum length 12.',
      )
      expect(section.text()).not.toContain('Your password was changed')
    })

    it('shows a wrong current password under that field and never IAM text', async () => {
      const iam = fakeIam({
        changePassword: vi.fn(async () => {
          throw problem(
            400,
            'invalid_current_password',
            'The current password is not right.',
          )
        }),
      })
      const { wrapper } = view(null, { iam })
      await flushPromises()
      await fill(wrapper, 'nope', 'a-new-password')
      const section = wrapper.get('section[aria-labelledby="password"]')
      expect(section.text()).toContain('That is not your current password.')
      expect(section.text()).not.toContain('The current password is not right.')
    })

    it('asks to wait after too many attempts', async () => {
      const iam = fakeIam({
        changePassword: vi.fn(async () => {
          throw problem(429, 'rate_limited')
        }),
      })
      const { wrapper } = view(null, { iam })
      await flushPromises()
      await fill(wrapper, 'old', 'a-new-password')
      expect(wrapper.text()).toContain('Too many attempts.')
    })
  })

  describe('an account without a password here', () => {
    it('offers neither the email nor the password change, and says why', async () => {
      const iam = fakeIam({
        accountCapabilities: vi.fn(async () => ({
          canChangeName: true,
          canChangeEmail: false,
          canChangePassword: false,
        })),
      })
      const { wrapper } = view(null, { iam })
      await flushPromises()
      expect(wrapper.find('section[aria-labelledby="email"]').exists()).toBe(
        false,
      )
      expect(wrapper.find('section[aria-labelledby="password"]').exists()).toBe(
        false,
      )
      expect(wrapper.text()).toContain(
        'This account signs in through another service',
      )
      expect(wrapper.find('section[aria-labelledby="name"]').exists()).toBe(
        true,
      )
    })

    it('says so, with a retry, when what can be changed is not known', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const iam = fakeIam({
        accountCapabilities: vi
          .fn()
          .mockRejectedValueOnce(new Error('down'))
          .mockResolvedValue({
            canChangeName: true,
            canChangeEmail: true,
            canChangePassword: true,
          }),
      })
      const { wrapper } = view(null, { iam })
      await flushPromises()
      expect(wrapper.text()).toContain(
        'We could not check what you can change.',
      )
      await button(wrapper, 'Try again').trigger('click')
      await flushPromises()
      expect(wrapper.find('section[aria-labelledby="password"]').exists()).toBe(
        true,
      )
    })
  })
})
