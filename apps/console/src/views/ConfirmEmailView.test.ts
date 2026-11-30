import { IamError } from '@opendatahub/api'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RouterView, type Router } from 'vue-router'
import { appPlugins, fakeIam, person } from '../../test/support.ts'
import ConfirmEmailView from './ConfirmEmailView.vue'

afterEach(() => {
  document.body.innerHTML = ''
})

async function open(location: string, iam = fakeIam()) {
  const plugins = appPlugins({ signedIn: true, iam }, ConfirmEmailView)
  const router = plugins[0] as Router
  await router.push(location)
  const wrapper = mount(RouterView, {
    global: { plugins },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, router, iam }
}

describe('ConfirmEmailView', () => {
  it('posts the token of the link once and shows the new address', async () => {
    const iam = fakeIam({
      confirmEmail: vi.fn(async () => person({ email: 'new@example.org' })),
    })
    const { wrapper } = await open('/profile/confirm-email?token=a.b.c', iam)
    expect(iam.confirmEmail).toHaveBeenCalledExactlyOnceWith('a.b.c')
    expect(wrapper.text()).toContain(
      'Your email address is now new@example.org, and verified.',
    )
    expect(wrapper.get('a').attributes('href')).toBe('/profile')
  })

  it('takes the token out of the address bar, where it would stay in history', async () => {
    const { router } = await open('/profile/confirm-email?token=a.b.c')
    expect(router.currentRoute.value.fullPath).toBe('/profile/confirm-email')
  })

  it.each([
    ['invalid_token', 400, 'This link is not valid.'],
    ['email_taken', 409, 'This address now belongs to another account'],
    ['mail_unavailable', 503, 'The email could not be sent'],
  ])(
    'explains a refusal with code %s in the console words, not IAM text',
    async (code, status, text) => {
      const iam = fakeIam({
        confirmEmail: vi.fn(async () => {
          throw new IamError(status, code, 'IAM English text')
        }),
      })
      const { wrapper } = await open('/profile/confirm-email?token=a.b.c', iam)
      expect(wrapper.text()).toContain(text)
      expect(wrapper.text()).not.toContain('IAM English text')
      expect(wrapper.text()).not.toContain('is now')
      expect(wrapper.get('a').attributes('href')).toBe('/profile')
    },
  )

  it('says the link is not valid when it carries no token, without asking IAM', async () => {
    const { wrapper, iam } = await open('/profile/confirm-email')
    expect(iam.confirmEmail).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('This link is not valid.')
  })
})
