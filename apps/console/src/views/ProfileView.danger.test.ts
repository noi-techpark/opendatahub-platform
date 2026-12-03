import { IamError } from '@opendatahub/api'
import type { IamClient } from '@opendatahub/api'
import { flushPromises, mount } from '@vue/test-utils'
import { encodePayload } from '@opendatahub/pin'
import { urlQuery } from 'opendatahub-vue-design/url-state'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { appPlugins, config, fakeIam } from '../../test/support.ts'
import {
  carsharingId,
  descriptor,
  storedSettings,
  storeWidgets,
} from '../../test/store.ts'
import { SETTINGS_NAMESPACE } from '../settings/console-settings.ts'
import OverviewView from './OverviewView.vue'
import ProfileView from './ProfileView.vue'

vi.mock('../dashboard/loader.ts', () => ({
  loadWidget: () => new Promise<void>(() => undefined),
  loadStoreScripts: () => new Promise<void>(() => undefined),
}))

const on = { ...config, storeWidgets }
const link = `/add?${new URLSearchParams({
  v: '1',
  source: 'store',
  id: carsharingId,
  version: 'c577cd12',
  options: encodePayload({ language: 'de' }),
})}`

let fetcher: ReturnType<typeof vi.fn>
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  )
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1200)
  fetcher = vi.fn(async (url: string) =>
    String(url).includes('/descriptor/')
      ? Response.json(descriptor())
      : Response.json({ items: [], data: [] }),
  )
  vi.stubGlobal('fetch', fetcher)
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.body.replaceChildren()
})

/** The console's profile and dashboard under one router and one app, as the shell mounts them. */
async function app(options: {
  location: string
  iam: IamClient
  config?: typeof config | typeof on
}) {
  const router = createRouter({
    history: createMemoryHistory(),
    ...urlQuery,
    routes: [
      { path: '/profile', component: ProfileView },
      { path: '/', alias: ['/add'], component: OverviewView },
    ],
  })
  const plugins = [
    router,
    ...appPlugins({
      signedIn: true,
      config: options.config ?? on,
      iam: options.iam,
    }),
  ]
  await router.push(options.location)
  const wrapper = mount(RouterView, {
    global: { plugins },
    attachTo: document.body,
  })
  await flushPromises()
  await flushPromises()
  return { wrapper, router }
}

/** IAM holding the person's settings, or nothing for them, and an empty dashboard. */
function iamWith(settings?: boolean) {
  return fakeIam({
    getData: vi.fn(async (namespace: string) =>
      namespace === SETTINGS_NAMESPACE && settings !== undefined
        ? storedSettings(settings)
        : undefined,
    ),
  })
}

const zone = () => document.querySelector('[data-testid="danger-zone"]')
const toggle = () =>
  zone()!.querySelector('[role="switch"]') as HTMLButtonElement
const button = (name: string) =>
  [...document.querySelectorAll('button')].find(
    (candidate) => candidate.textContent?.trim() === name,
  ) as HTMLButtonElement | undefined

async function click(target: HTMLElement | undefined) {
  if (!target) throw new Error('nothing to click')
  target.click()
  await flushPromises()
}

describe('the Danger zone of the profile', () => {
  it('is not there while the deployment switch is off, and reads no setting', async () => {
    const iam = iamWith(true)
    await app({ location: '/profile', iam, config })
    expect(zone()).toBeNull()
    expect(iam.getData).not.toHaveBeenCalled()
  })

  it('holds the store widgets switch, off by default, with what it risks', async () => {
    await app({ location: '/profile', iam: iamWith() })
    expect(zone()!.textContent).toContain('Danger zone')
    expect(zone()!.textContent).toContain('Widgets from the webcomponent store')
    expect(zone()!.textContent).toContain('made by other publishers')
    expect(toggle().getAttribute('aria-checked')).toBe('false')
  })

  it('asks before turning store widgets on, and writes nothing when cancelled', async () => {
    const iam = iamWith()
    await app({ location: '/profile', iam })
    await click(toggle())
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain(
      'Turn on widgets from the webcomponent store?',
    )
    await click(button('Cancel'))
    expect(iam.putData).not.toHaveBeenCalled()
    expect(toggle().getAttribute('aria-checked')).toBe('false')
  })

  it('saves the opt-in to IAM user data once confirmed', async () => {
    const iam = iamWith()
    await app({ location: '/profile', iam })
    await click(toggle())
    await click(button('Turn on'))
    expect(iam.putData).toHaveBeenCalledWith(
      SETTINGS_NAMESPACE,
      expect.objectContaining({ schema: 1, storeWidgets: true }),
      { create: true },
    )
    expect(toggle().getAttribute('aria-checked')).toBe('true')
    expect(zone()!.textContent).toContain(
      'Store widgets are on for your account.',
    )
  })

  it('turns store widgets off at once, over the version it read', async () => {
    const iam = iamWith(true)
    await app({ location: '/profile', iam })
    expect(toggle().getAttribute('aria-checked')).toBe('true')
    await click(toggle())
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(iam.putData).toHaveBeenCalledWith(
      SETTINGS_NAMESPACE,
      expect.objectContaining({ storeWidgets: false }),
      { ifMatch: '"7"' },
    )
    expect(toggle().getAttribute('aria-checked')).toBe('false')
  })

  it("applies the person's change over another tab's write", async () => {
    const iam = iamWith(true)
    vi.mocked(iam.putData)
      .mockRejectedValueOnce(new IamError(412, 'precondition_failed', 'stale'))
      .mockImplementation(async (_namespace, data) => ({
        data,
        version: '"9"',
      }))
    await app({ location: '/profile', iam })
    await click(toggle())
    expect(iam.putData).toHaveBeenCalledTimes(2)
    expect(iam.getData).toHaveBeenCalledTimes(2)
    expect(toggle().getAttribute('aria-checked')).toBe('false')
  })

  it('says once, inside the dialog, that turning it on could not be saved', async () => {
    const iam = iamWith()
    vi.mocked(iam.putData).mockRejectedValue(new Error('offline'))
    await app({ location: '/profile', iam })
    await click(toggle())
    await click(button('Turn on'))
    // Only the elements that hold the words themselves, not their ancestors.
    const failures = [...document.body.querySelectorAll('*')].filter(
      (node) =>
        node.children.length === 0 &&
        node.textContent?.includes('could not be saved'),
    )
    expect(failures).toHaveLength(1)
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain(
      'could not be saved',
    )
  })

  it('describes the switch by what it lets in, and the dialog by its three points', async () => {
    await app({ location: '/profile', iam: iamWith() })
    const risk = document.getElementById(
      toggle().getAttribute('aria-describedby')!,
    )!
    expect(risk.textContent).toContain('Off unless you turn it on')
    await click(toggle())
    const dialog = document.querySelector('[role="dialog"]')!
    const description = document.getElementById(
      dialog.getAttribute('aria-describedby')!,
    )!
    expect(description.textContent).toBe(
      'Other publishers make these widgets. Open Data Hub does not check them.',
    )
    const points = [...dialog.querySelectorAll('li')].map((point) =>
      point.textContent?.trim(),
    )
    expect(points).toEqual([
      'A widget can send what you choose in it, and your IP address, to any website.',
      'It never sees your account or your tokens, and you are asked before each one is added.',
    ])
    expect(
      dialog.textContent!.split('Other publishers make these widgets.').length,
      'the lead sentence is printed once',
    ).toBe(2)
  })

  it('says the widget sees the session where it runs in the console page itself', async () => {
    await app({
      location: '/profile',
      iam: iamWith(),
      config: {
        ...config,
        storeWidgets: { ...storeWidgets, isolation: 'dom' },
      },
    })
    await click(toggle())
    const points = [...document.querySelectorAll('[role="dialog"] li')].map(
      (point) => point.textContent?.trim(),
    )
    expect(points[1]).toContain('with access to your session')
    expect(points.join(' ')).not.toContain('never sees your account')
  })

  it('says so when the setting could not be saved', async () => {
    const iam = iamWith(true)
    vi.mocked(iam.putData).mockRejectedValue(new Error('offline'))
    await app({ location: '/profile', iam })
    await click(toggle())
    expect(zone()!.textContent).toContain('Your setting could not be saved.')
    expect(toggle().getAttribute('aria-checked')).toBe('true')
  })
})

describe('a store link of a person who has not opted in', () => {
  it('keeps the link through the Danger zone and continues the add flow once confirmed', async () => {
    const iam = iamWith(false)
    const { router } = await app({ location: link, iam })
    const toDangerZone = [
      ...document.querySelectorAll('[data-testid="store-refused"] a'),
    ].find((a) => a.textContent?.trim() === 'Turn on in your profile')!
    expect(fetcher).not.toHaveBeenCalledWith(
      expect.stringContaining('/descriptor/'),
      expect.anything(),
    )

    await router.push(toDangerZone.getAttribute('href')!)
    await flushPromises()
    expect(zone()!.textContent).toContain(
      'Turn this on to go back to the widget',
    )
    await click(toggle())
    await click(button('Turn on'))
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe(link)
    expect(
      document.querySelector('[data-testid="store-confirm"]'),
    ).not.toBeNull()
    expect(fetcher).toHaveBeenCalledWith(
      expect.stringContaining(
        `/webcomponent/${carsharingId}/descriptor/c577cd12`,
      ),
      expect.anything(),
    )
  })

  it('never follows a return address other than a store link', async () => {
    const iam = iamWith(false)
    const { router } = await app({
      location: `/profile?${new URLSearchParams({ return: 'https://evil.example/add?v=1' })}#danger-zone`,
      iam,
    })
    expect(zone()!.textContent).not.toContain('Turn this on to go back')
    await click(toggle())
    await click(button('Turn on'))
    expect(router.currentRoute.value.path).toBe('/profile')
  })
})
