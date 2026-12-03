import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  anna,
  edda,
  appUrls,
  consoleUrl,
  harness,
  helpEmail,
  iamUrl,
  type Harness,
} from '../../test/support.ts'
import AppShell from './AppShell.vue'

// The language tests drive the native picker of a touch screen; the designed list has its own tests in the design system.
function touchScreen(): void {
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: query.includes('pointer: coarse'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
}

beforeEach(touchScreen)

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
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
    config: { ...config, iamUrl, appUrls, helpEmail, ssoTimeoutMs: 4_000 },
  })
  return { wrapper }
}

const accountLink = (wrapper: VueWrapper) =>
  wrapper.find('button[aria-haspopup="menu"]')

async function openAccountMenu(wrapper: VueWrapper) {
  await accountLink(wrapper).trigger('keydown', { key: 'Enter' })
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

  it('names the app by its own name in the wordmark', () => {
    const { wrapper } = shell(harness())
    expect(wrapper.get('header a').text()).toBe('Console')
  })

  it('renders its content in the main region', () => {
    const wrapper = harness().mountShell(
      AppShell,
      {
        appName: 'Console',
        config: {
          badge: null,
          iamUrl,
          appUrls,
          helpEmail,
          ssoTimeoutMs: 4_000,
        },
      },
      { default: () => 'Overview' },
    )
    expect(wrapper.get('main').text()).toBe('Overview')
  })
})

describe('an anonymous visitor', () => {
  it('gets Log in and Register in the header, and Log in starts the sign-in', async () => {
    const context = harness()
    const signIn = vi.spyOn(context.session, 'signIn').mockResolvedValue()
    const { wrapper } = shell(context)
    expect(accountLink(wrapper).exists()).toBe(false)
    const button = wrapper
      .findAll('header button')
      .find((candidate) => candidate.text() === 'Log in')!
    await button.trigger('click')
    expect(signIn).toHaveBeenCalledOnce()
    expect(context.network).not.toHaveBeenCalled()
  })

  it('registers at Keycloak with Register', async () => {
    const context = harness()
    const register = vi.spyOn(context.session, 'register').mockResolvedValue()
    const { wrapper } = shell(context)
    await wrapper
      .findAll('header button')
      .find((candidate) => candidate.text() === 'Register')!
      .trigger('click')
    expect(register).toHaveBeenCalledOnce()
  })

  it('gets Send a request, which writes to the help address with a subject', () => {
    const { wrapper } = shell(harness())
    expect(wrapper.get('header a[href^="mailto:"]').attributes('href')).toBe(
      `mailto:${helpEmail}?subject=Open%20Data%20Hub%20request`,
    )
    expect(wrapper.get('header a[href^="mailto:"]').text()).toBe(
      'Send a request',
    )
  })

  it('links the logo to the website of the environment and has no such link among the header buttons', () => {
    const { wrapper } = shell(harness())
    const links = wrapper.findAll(`header a[href="${appUrls.website}"]`)
    expect(links).toHaveLength(1)
    expect(links[0]!.get('img').attributes('alt')).toBe('Open Data Hub')
    expect(links[0]!.attributes('target')).toBeUndefined()
  })

  it('gets a language picker, a designed list with a mouse', () => {
    vi.unstubAllGlobals()
    const { wrapper } = shell(harness())
    expect(wrapper.find('header [role="combobox"]').exists()).toBe(true)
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

  it('gets the site frame even when the app asks for the account frame', () => {
    const wrapper = harness().mountShell(AppShell, {
      layout: 'account',
      appName: 'Console',
      currentLabel: 'Overview',
      groups: [
        { id: 'a', items: [{ id: 'o', label: 'Overview', href: '#o' }] },
      ],
      config: {
        badge: null,
        iamUrl,
        appUrls,
        helpEmail,
        ssoTimeoutMs: 4_000,
      },
    })
    expect(wrapper.find('aside').exists()).toBe(false)
    expect(
      wrapper.findAll('header button').some((b) => b.text() === 'Log in'),
    ).toBe(true)
  })
})

describe('a signed-in person', () => {
  it('has the avatar as the account link, with the name IAM gives, and no Log in', async () => {
    const context = harness()
    const { wrapper } = shell(context)
    await context.signInAs(edda)
    await vi.waitFor(() =>
      expect(accountLink(wrapper).get('.sr-only').text()).toBe(
        'Account: Edda Editor',
      ),
    )
    const items = await openAccountMenu(wrapper)
    expect(items.map((item) => item.textContent?.trim())).toEqual([
      'Profile',
      'Sign out',
    ])
    expect(items[0]!.getAttribute('href')).toBe(`${consoleUrl}/profile`)
    expect(
      wrapper
        .findAll('header button')
        .some((b) => ['Log in', 'Register'].includes(b.text())),
    ).toBe(false)
  })

  it('takes the profile path the app gives, which its router can follow', async () => {
    const context = harness()
    const wrapper = context.mountShell(AppShell, {
      appName: 'Console',
      accountHref: '/profile',
      config: { badge: null, iamUrl, helpEmail, appUrls },
    })
    await context.signInAs(edda)
    expect((await openAccountMenu(wrapper))[0]!.getAttribute('href')).toBe(
      '/profile',
    )
  })

  it('gets a Console button to the console of the environment when the app asks for it', async () => {
    const context = harness()
    const wrapper = context.mountShell(AppShell, {
      appName: 'Discovery',
      withConsoleLink: true,
      config: { badge: null, iamUrl, helpEmail, appUrls },
    })
    const button = () =>
      wrapper
        .findAll('header a')
        .find((link) => link.attributes('href') === consoleUrl)
    expect(button()).toBeUndefined()
    await context.signInAs(edda)
    await vi.waitFor(() => expect(button()).toBeDefined())
    expect(button()!.attributes('href')).toBe(consoleUrl)
  })

  it('has no Console button unless the app asks for it', async () => {
    const context = harness()
    const { wrapper } = shell(context)
    await context.signInAs(edda)
    await openAccountMenu(wrapper)
    expect(
      wrapper
        .findAll('header a')
        .some((link) => link.attributes('href') === consoleUrl),
    ).toBe(false)
  })

  it('shows an empty badge while IAM has not answered, never the username that the name would replace', async () => {
    const context = harness()
    const { wrapper } = shell(context)
    const answer = context.network.getMockImplementation()!
    context.network.mockImplementation((input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input))
      return url.pathname === '/v1/me'
        ? new Promise<Response>(() => {})
        : answer(input, init)
    })
    await context.signInAs(edda)
    expect(accountLink(wrapper).get('.sr-only').text()).toBe('Account:')
  })

  it('falls back to the username when IAM fails', async () => {
    const context = harness()
    context.failure.me = true
    const { wrapper } = shell(context)
    await context.signInAs(edda)
    await vi.waitFor(() =>
      expect(accountLink(wrapper).get('.sr-only').text()).toBe(
        'Account: editor',
      ),
    )
  })

  it('signs out from the avatar menu, which is the only Sign out of the header bar', async () => {
    const context = harness()
    const signOut = vi.spyOn(context.session, 'signOut')
    const { wrapper } = shell(context)
    await context.signInAs(edda)
    expect(
      wrapper.findAll('header button').some((b) => b.text() === 'Sign out'),
    ).toBe(false)
    const items = await openAccountMenu(wrapper)
    items.at(-1)!.click()
    expect(signOut).toHaveBeenCalledOnce()
  })

  it('draws no bell, there being no notifications', async () => {
    const context = harness()
    const { wrapper } = shell(context)
    await context.signInAs(edda)
    expect(wrapper.find('button[aria-label^="Notifications"]').exists()).toBe(
      false,
    )
  })
})

describe('the account frame', () => {
  const groups = [
    {
      id: 'admin',
      label: 'Account administration',
      items: [
        { id: 'profile', label: 'Profile', href: '#profile', current: true },
        { id: 'tokens', label: 'Credentials', href: '#tokens' },
      ],
    },
  ]

  function accountShell(context: Harness) {
    vi.stubGlobal(
      'matchMedia',
      (query: string) =>
        ({
          matches: true,
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    )
    return context.mountShell(
      AppShell,
      {
        layout: 'account',
        appName: 'Console',
        currentLabel: 'Profile',
        userSummary: 'Individual',
        groups,
        config: { badge: 'LOCAL', iamUrl, appUrls, helpEmail },
      },
      { default: () => 'Page', 'nav-footer': () => 'Docs' },
    )
  }

  afterEach(() => vi.unstubAllGlobals())

  it('shows the sidebar, the person and the footer, full width, once signed in', async () => {
    const context = harness()
    const wrapper = accountShell(context)
    await context.signInAs(edda)
    await vi.waitFor(() =>
      expect(wrapper.find('aside nav').exists()).toBe(true),
    )
    await vi.waitFor(() =>
      expect(wrapper.get('aside').text()).toContain('Edda Editor'),
    )
    const aside = wrapper.get('aside')
    expect(aside.get('nav').attributes('aria-label')).toBe('Account')
    expect(aside.text()).toContain('Edda Editor')
    expect(aside.text()).toContain('Individual')
    expect(aside.text()).toContain('Docs')
    expect(aside.get('a[href="#profile"]').attributes('aria-current')).toBe(
      'page',
    )
    expect(wrapper.get('main#main').text()).toBe('Page')
    expect(wrapper.get('main#main').element.className).not.toMatch(
      /max-w-|container/,
    )
  })

  it('has Send a request in the header, as in the mockup', async () => {
    const context = harness()
    const wrapper = accountShell(context)
    await context.signInAs(edda)
    await vi.waitFor(() => expect(wrapper.find('aside').exists()).toBe(true))
    expect(wrapper.get('header a[href^="mailto:"]').attributes('href')).toBe(
      `mailto:${helpEmail}?subject=Open%20Data%20Hub%20request`,
    )
  })

  it('puts the request and Sign out in that order in the small-screen menu', async () => {
    const context = harness()
    const wrapper = accountShell(context)
    await context.signInAs(edda)
    await vi.waitFor(() => expect(wrapper.find('aside').exists()).toBe(true))
    await wrapper.get('button[aria-haspopup="dialog"]').trigger('click')
    await flushPromises()
    const dialog = document.body.querySelector('[role="dialog"]')!
    const order = [...dialog.querySelectorAll('a, button')]
      .map((element) => element.textContent?.trim())
      .filter((text) => ['Send a request', 'Sign out'].includes(text ?? ''))
    expect(order).toEqual(['Send a request', 'Sign out'])
  })

  it('keeps the environment tag beside the wordmark', async () => {
    const context = harness()
    const wrapper = accountShell(context)
    await context.signInAs(edda)
    await vi.waitFor(() => expect(wrapper.find('aside').exists()).toBe(true))
    expect(wrapper.get('header [data-testid="environment-badge"]').text()).toBe(
      'Environment: LOCAL',
    )
  })

  it('keeps the language picker and sign-out in the header', async () => {
    const context = harness()
    const signOut = vi.spyOn(context.session, 'signOut')
    const wrapper = accountShell(context)
    await context.signInAs(edda)
    await vi.waitFor(() => expect(wrapper.find('aside').exists()).toBe(true))
    expect(wrapper.find('header select').exists()).toBe(true)
    ;(await openAccountMenu(wrapper)).at(-1)!.click()
    expect(signOut).toHaveBeenCalledOnce()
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
    await vi.waitFor(() => expect(accountLink(wrapper).exists()).toBe(true))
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
    await vi.waitFor(() => expect(accountLink(wrapper).exists()).toBe(true))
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

describe('the session-expired dialog', () => {
  it('stays closed while the session holds', () => {
    shell(harness())
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })
})
