import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  anna,
  catalogTool,
  edda,
  harness,
  iamUrl,
  type Harness,
} from '../../test/support.ts'
import AppShell from './AppShell.vue'

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
  localStorage.clear()
  sessionStorage.clear()
})

function shell(
  context: Harness,
  config: { badge: 'LOCAL' | 'TEST' | null } = { badge: null },
) {
  const wrapper = context.mountShell(AppShell, {
    appName: 'Console',
    config: { ...config, iamUrl },
  })
  return { wrapper }
}

async function openMenu(wrapper: VueWrapper) {
  await wrapper
    .get('button[aria-label="User menu"]')
    .trigger('keydown', { key: 'Enter' })
  await flushPromises()
  return [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
}

describe('the environment badge', () => {
  it.each([
    ['LOCAL', 'LOCAL'],
    ['TEST', 'TESTING'],
  ] as const)('shows %s', (badge, text) => {
    const { wrapper } = shell(harness(), { badge })
    expect(wrapper.get('[data-testid="environment-badge"]').text()).toBe(
      `Environment: ${text}`,
    )
  })

  it.each([
    ['en', 'Environment'],
    ['it', 'Ambiente'],
    ['de', 'Umgebung'],
  ])(
    'keeps the environment name in capitals and untranslated in %s',
    (language, label) => {
      const { wrapper } = shell(harness({ languages: [language] }), {
        badge: 'TEST',
      })
      const badge = wrapper.get('[data-testid="environment-badge"]')
      expect(badge.text()).toBe(`${label}: TESTING`)
      expect(badge.get('.sr-only').text()).toBe(`${label}:`)
    },
  )

  it('sits in the header right after the wordmark', () => {
    const { wrapper } = shell(harness(), { badge: 'TEST' })
    const badge = wrapper.get('header [data-testid="environment-badge"]')
    expect(wrapper.get('header a').element.nextElementSibling).toBe(
      badge.element,
    )
  })

  it('is absent in production', () => {
    const { wrapper } = shell(harness())
    expect(wrapper.find('[data-testid="environment-badge"]').exists()).toBe(
      false,
    )
  })
})

describe('the frame', () => {
  it('has the landmarks and a skip link to the main content', () => {
    const { wrapper } = shell(harness())
    expect(wrapper.find('header').exists()).toBe(true)
    expect(wrapper.find('main#main').exists()).toBe(true)
    expect(wrapper.get('a[href="#main"]').text()).toBe('Skip to content')
  })

  it('names the app under the brand', () => {
    const { wrapper } = shell(harness())
    expect(wrapper.get('header a').attributes('aria-label')).toBe(
      'OpenDataHub Console',
    )
  })

  it('renders its content in the main region', () => {
    const wrapper = harness().mountShell(
      AppShell,
      { appName: 'Console', config: { badge: null, iamUrl } },
      { default: () => 'Overview' },
    )
    expect(wrapper.get('main').text()).toBe('Overview')
  })
})

describe('an anonymous visitor', () => {
  it('gets a sign-in button that starts the sign-in', async () => {
    const context = harness()
    const signIn = vi.spyOn(context.session, 'signIn').mockResolvedValue()
    const { wrapper } = shell(context)
    expect(wrapper.find('[data-testid="user-name"]').exists()).toBe(false)
    const button = wrapper
      .findAll('button')
      .find((candidate) => candidate.text() === 'Sign in')!
    await button.trigger('click')
    expect(signIn).toHaveBeenCalledOnce()
    expect(context.network).not.toHaveBeenCalled()
  })

  it('switches language in the browser only', async () => {
    const context = harness()
    const { wrapper } = shell(context)
    await wrapper.get('select').setValue('it')
    expect(context.controller.get()).toBe('it')
    expect(wrapper.text()).toContain('Accedi')
    expect(
      context.network.mock.calls.filter(([, init]) => init?.method === 'PUT'),
    ).toHaveLength(0)
  })
})

describe('a signed-in person', () => {
  it('sees the name IAM gives, and the sign-in button is gone', async () => {
    const context = harness()
    const { wrapper } = shell(context)
    await context.signInAs(edda)
    await vi.waitFor(() =>
      expect(wrapper.get('[data-testid="user-name"]').text()).toBe(
        'Edda Editor',
      ),
    )
    expect(
      wrapper.findAll('button').some((button) => button.text() === 'Sign in'),
    ).toBe(false)
  })

  it('falls back to the username while IAM has not answered', async () => {
    const context = harness()
    const { wrapper } = shell(context)
    await context.signInAs(edda)
    expect(wrapper.get('[data-testid="user-name"]').text()).toBe('editor')
  })

  it('opens a menu with their tools as links, the account and sign-out', async () => {
    const context = harness()
    const { wrapper } = shell(context)
    await context.signInAs(edda)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Edda Editor'))

    const items = await openMenu(wrapper)
    expect(items.map((item) => item.textContent?.trim())).toEqual([
      catalogTool.label,
      'Account',
      'Sign out',
    ])

    expect(items[0]!.getAttribute('href')).toBe(catalogTool.url)
  })

  it('links to the account page of IAM from the menu', async () => {
    const context = harness()
    const { wrapper } = shell(context)
    await context.signInAs(edda)
    const items = await openMenu(wrapper)
    expect(items[1]!.getAttribute('href')).toBe(iamUrl)
  })

  it('signs out from the menu', async () => {
    const context = harness()
    const signOut = vi.spyOn(context.session, 'signOut')
    const { wrapper } = shell(context)
    await context.signInAs(edda)
    const items = await openMenu(wrapper)
    items.at(-1)!.click()
    expect(signOut).toHaveBeenCalledOnce()
  })

  it('lists only the account when they have no tools', async () => {
    const context = harness({ tools: [] })
    const { wrapper } = shell(context)
    await context.signInAs(edda)
    await vi.waitFor(() => expect(context.network).toHaveBeenCalled())
    await flushPromises()
    const items = await openMenu(wrapper)
    expect(items.map((item) => item.textContent?.trim())).toEqual([
      'Account',
      'Sign out',
    ])
  })
})

describe('the language of a signed-in person', () => {
  it('is the one IAM holds', async () => {
    const context = harness()
    const { wrapper } = shell(context)
    await context.signInAs(anna)
    await vi.waitFor(() => expect(context.controller.get()).toBe('de'))
    expect((wrapper.get('select').element as HTMLSelectElement).value).toBe(
      'de',
    )
  })

  it('is saved to IAM when they switch', async () => {
    const context = harness()
    const { wrapper } = shell(context)
    await context.signInAs(edda)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Edda Editor'))
    await wrapper.get('select').setValue('it')
    await vi.waitFor(() =>
      expect(context.preferences).toEqual([{ locale: 'it' }]),
    )
  })

  it('follows the next person, not the one before', async () => {
    const context = harness()
    shell(context)
    await context.signInAs(anna)
    await vi.waitFor(() => expect(context.controller.get()).toBe('de'))
    await context.signInAs({ ...edda, locale: 'it' })
    await vi.waitFor(() => expect(context.controller.get()).toBe('it'))
  })
})

describe('the language of the next person', () => {
  it('is the anonymous choice when they have none saved, not the last language', async () => {
    const context = harness()
    shell(context)
    await context.signInAs(anna)
    await vi.waitFor(() => expect(context.controller.get()).toBe('de'))
    await context.signInAs({ ...edda, locale: null })
    await vi.waitFor(() => expect(context.controller.get()).toBe('en'))
  })

  it('keeps what an anonymous visitor chose after sign-out of the one before', async () => {
    const context = harness()
    const { wrapper } = shell(context)
    await wrapper.get('select').setValue('it')
    await context.signInAs(anna)
    await vi.waitFor(() => expect(context.controller.get()).toBe('de'))
    context.session.signOut()
    await vi.waitFor(() => expect(context.controller.get()).toBe('it'))
  })
})

describe('saving the language', () => {
  it('tells the person when IAM could not be reached, and tries again on request', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const context = harness()
    const { wrapper } = shell(context)
    await context.signInAs(edda)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Edda Editor'))
    context.failure.saves = true
    await wrapper.get('select').setValue('it')
    await vi.waitFor(() =>
      expect(wrapper.text()).toContain('Non è stato possibile'),
    )
    context.failure.saves = false
    const retry = wrapper
      .findAll('button')
      .find((button) => button.text() === 'Riprova')!
    await retry.trigger('click')
    await vi.waitFor(() =>
      expect(context.preferences).toEqual([{ locale: 'it' }]),
    )
    await vi.waitFor(() =>
      expect(wrapper.text()).not.toContain('Non è stato possibile'),
    )
  })
})

describe('tools that are not web links', () => {
  it('are left out of the menu', async () => {
    const context = harness({
      tools: [
        catalogTool,
        { ...catalogTool, id: 'x', label: 'Bad', url: 'javascript:alert(1)' },
      ],
    })
    const { wrapper } = shell(context)
    await context.signInAs(edda)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Edda Editor'))
    await flushPromises()
    const items = await openMenu(wrapper)
    expect(items.map((item) => item.textContent?.trim())).toEqual([
      catalogTool.label,
      'Account',
      'Sign out',
    ])
  })
})

describe('the session-expired dialog', () => {
  it('stays closed while the session holds', () => {
    shell(harness())
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })
})
