import { createState, type Session } from '@opendatahub/auth'
import { sessionPlugin } from '@opendatahub/auth/vue'
import { createLocale } from '@opendatahub/i18n'
import { createI18nPlugin } from '@opendatahub/i18n/vue'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SessionExpired from './SessionExpired.vue'

afterEach(() => {
  document.body.innerHTML = ''
  localStorage.clear()
})

function dialog(options: { expired: boolean; signedBack?: boolean }) {
  const session = {
    signedIn: createState(true),
    status: createState('signed-in'),
    user: createState('editor'),
    subject: createState('user-1'),
    accessToken: createState(''),
    signInNeeded: createState(options.expired),
    recovered: createState(0),
    notice: createState(null),
    signInInPlace: vi.fn(async () => options.signedBack ?? true),
    signOut: vi.fn(),
  }
  mount(SessionExpired, {
    global: {
      plugins: [
        sessionPlugin(session as unknown as Session),
        createI18nPlugin(createLocale({ languages: ['en'], document: null })),
      ],
    },
    attachTo: document.body,
  })
  return session
}

function pressEscape() {
  document
    .querySelector('[role="dialog"]')!
    .dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    )
}

const button = (name: string) =>
  [...document.querySelectorAll('button')].find(
    (candidate) => candidate.textContent?.trim() === name,
  )

describe('SessionExpired', () => {
  it('is closed while the session holds', () => {
    dialog({ expired: false })
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('opens when the sign-in ended, in a dialog named by its title', async () => {
    dialog({ expired: true })
    await flushPromises()
    const open = document.querySelector('[role="dialog"]')!
    expect(open.textContent).toContain('Your session ended')
    expect(open.getAttribute('aria-labelledby')).toBeTruthy()
  })

  it('signs in again in place', async () => {
    const session = dialog({ expired: true })
    await flushPromises()
    button('Sign in again')!.click()
    expect(session.signInInPlace).toHaveBeenCalledOnce()
  })

  it('says so when the sign-in window was closed without an answer', async () => {
    dialog({ expired: true, signedBack: false })
    await flushPromises()
    button('Sign in again')!.click()
    await flushPromises()
    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      'The sign-in window was closed.',
    )
  })

  it.each([
    ['Escape', () => pressEscape()],
    [
      'the close button',
      () =>
        document
          .querySelector<HTMLElement>('button[aria-label="Close"]')!
          .click(),
    ],
  ])(
    'keeps asking for the sign-in on the page when dismissed with %s',
    async (_how, dismiss) => {
      const session = dialog({ expired: true })
      await flushPromises()
      expect(document.querySelector('[role="dialog"]')).not.toBeNull()
      dismiss()
      await flushPromises()
      expect(document.querySelector('[role="dialog"]')).toBeNull()
      const banner = document.querySelector('[data-testid="session-expired"]')!
      expect(banner.textContent).toContain('Your session ended')
      const again = [...banner.querySelectorAll('button')].find(
        (candidate) => candidate.textContent?.trim() === 'Sign in again',
      )!
      again.click()
      expect(session.signInInPlace).toHaveBeenCalledOnce()
    },
  )

  it('shows neither dialog nor banner once the sign-in is back', async () => {
    const session = dialog({ expired: true })
    await flushPromises()
    pressEscape()
    await flushPromises()
    session.signInNeeded.set(false)
    await flushPromises()
    expect(document.querySelector('[data-testid="session-expired"]')).toBeNull()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('opens the dialog again for the next expiry', async () => {
    const session = dialog({ expired: true })
    await flushPromises()
    pressEscape()
    await flushPromises()
    session.signInNeeded.set(false)
    await flushPromises()
    session.signInNeeded.set(true)
    await flushPromises()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  })

  it('offers to sign out instead', async () => {
    const session = dialog({ expired: true })
    await flushPromises()
    button('Sign out')!.click()
    expect(session.signOut).toHaveBeenCalledOnce()
  })
})
