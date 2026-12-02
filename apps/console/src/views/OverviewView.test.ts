import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  config,
  mountPage,
  catalogAccess,
  fakeIam,
  token,
  tool,
  type PluginOptions,
} from '../../test/support.ts'
import { MAX_PAYLOAD_CHARS, encodePayload } from '@opendatahub/pin'
import type { WebcomponentManifest } from '../dashboard/types.ts'
import { MAX_WIDGETS } from '../dashboard/types.ts'
import { serialize } from '../dashboard/document.ts'
import { defaultWidgets } from '../dashboard/defaults.ts'
import {
  configureSpecWidgets,
  mapPin as mapElementPin,
} from '../../test/store-widgets.ts'
import { storeWidgets, withOptIn } from '../../test/store.ts'
import OverviewView from './OverviewView.vue'

// The widget scripts are the browser's business; the page is tested around them.
vi.mock('../dashboard/loader.ts', () => ({
  loadWidget: () => new Promise<void>(() => undefined),
}))

// The map needs a role only when a test says so, to see what a pin to it says to a person without it.
const mapRole = vi.hoisted(() => ({ role: undefined as string | undefined }))
vi.mock('../dashboard/manifests.ts', async (original) => {
  const real = await original<typeof import('../dashboard/manifests.ts')>()
  return {
    ...real,
    manifestById: (id: string) => {
      const manifest = real.manifestById(id)
      return id === 'odh-map-view' && manifest && mapRole.role
        ? ({ ...manifest, requiredRole: mapRole.role } as WebcomponentManifest)
        : manifest
    },
  }
})

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  )
})
afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

async function view(options: PluginOptions) {
  const wrapper = await mountPage(OverviewView, options)
  await flushPromises()
  await flushPromises()
  return wrapper
}

const stored = (widgets = defaultWidgets({ tools: 3 })) => ({
  data: JSON.parse(JSON.stringify(serialize(widgets, []))),
  version: '"3"',
})

describe('OverviewView as the dashboard', () => {
  it('welcomes the person back by their first name', async () => {
    const wrapper = await view({ signedIn: true })
    expect(wrapper.get('h1').text()).toBe('Welcome back, Edda')
  })

  it('shows the old overview as the standard dashboard and says so', async () => {
    const wrapper = await view({ signedIn: true, tools: [tool] })
    const frames = wrapper.findAll('section h3').map((h) => h.text())
    expect(frames).toEqual(expect.arrayContaining(['My tools', 'Tokens']))
    expect(wrapper.text()).toContain('This is the standard dashboard.')
    expect(wrapper.text()).toContain('Customise dashboard')
  })

  it('shows each tool as a card with its wordmark and an Open button', async () => {
    const wrapper = await view({ signedIn: true, tools: [tool] })
    const card = wrapper.get('section li')
    expect(card.text()).toContain('Catalog')
    expect(card.text()).toContain('backoffice')
    const link = card.get('a')
    expect(link.text()).toBe('Open ↗')
    expect(link.attributes('href')).toBe(tool.url)
    expect(link.attributes('aria-label')).toBe('Open Catalog backoffice')
  })

  it('describes a tool in the language shown, else in English, else by its host', async () => {
    const wrapper = await view({ signedIn: true, tools: [tool] })
    expect(wrapper.text()).toContain('Edit the catalog.')
    wrapper.unmount()
    const bare = await view({
      signedIn: true,
      tools: [{ ...tool, description: {} }],
    })
    expect(bare.text()).toContain('backoffice.example')
  })

  it('does not read the APIs, which only the credentials need', async () => {
    const iam = fakeIam()
    await view({ signedIn: true, iam })
    expect(iam.apis).not.toHaveBeenCalled()
    expect(iam.listTokens).toHaveBeenCalled()
  })

  it('survives a tool whose URL is malformed', async () => {
    const wrapper = await view({
      signedIn: true,
      tools: [{ ...tool, url: 'not a url', description: {} }],
    })
    expect(wrapper.get('h1').text()).toContain('Welcome back')
  })

  it('says so when there are no tools, and points a newcomer to the first-access page', async () => {
    const wrapper = await view({ signedIn: true })
    expect(wrapper.text()).toContain('No tools are available to you yet.')
    expect(wrapper.get('a[href="/first-access"]').text()).toBe(
      'New here? See what you can do.',
    )
  })

  it('points a newcomer with open tools to the first-access page too', async () => {
    const wrapper = await view({ signedIn: true, tools: [tool] })
    expect(wrapper.text()).not.toContain('No tools are available to you yet.')
    expect(wrapper.get('a[href="/first-access"]').text()).toBe(
      'New here? See what you can do.',
    )
  })

  it('does not call a person with a role a newcomer', async () => {
    const wrapper = await view({ signedIn: true, access: [catalogAccess] })
    expect(wrapper.find('a[href="/first-access"]').exists()).toBe(false)
  })

  it('lists the real tokens with how long they last, and never invents numbers', async () => {
    const soon = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()
    const iam = fakeIam({
      listTokens: async () => [
        token({ id: 'a', name: 'forever' }),
        token({ id: 'b', name: 'ending', expiresAt: soon }),
        token({ id: 'c', name: 'later', expiresAt: '2030-03-05T00:00:00Z' }),
      ],
    })
    const wrapper = await view({ signedIn: true, iam })
    const text = wrapper.text()
    expect(text).toContain('forever')
    expect(text).toContain('no expiry')
    expect(text).toContain('expires in 3 days')
    expect(text).toContain('expires 03.2030')
  })

  it('offers no widget whose data does not exist', async () => {
    const wrapper = await view({ signedIn: true })
    expect(wrapper.text()).not.toMatch(
      /usage|notifications|requests|\d+k|RPS|unread/i,
    )
  })

  it('asks an anonymous visitor to sign in', async () => {
    const wrapper = await view({ signedIn: false })
    expect(wrapper.get('h1').text()).toBe('Overview')
    expect(wrapper.text()).toContain('Sign in to see your tools.')
  })
})

describe('OverviewView with a saved dashboard', () => {
  it('shows what was saved and not the standard notice', async () => {
    const widgets = defaultWidgets({ tools: 3 }).slice(0, 2)
    const wrapper = await view({
      signedIn: true,
      iam: fakeIam({ getData: vi.fn(async () => stored(widgets)) }),
    })
    expect(wrapper.findAll('section h3')).toHaveLength(2)
    expect(wrapper.text()).not.toContain('This is the standard dashboard.')
  })

  it('shows an empty saved dashboard as empty, with a way to add', async () => {
    const wrapper = await view({
      signedIn: true,
      iam: fakeIam({ getData: vi.fn(async () => stored([])) }),
    })
    expect(wrapper.text()).toContain('Your dashboard is empty.')
    expect(wrapper.text()).toContain('Add widget')
  })

  it('reports a dashboard it cannot read instead of replacing it', async () => {
    const iam = fakeIam({
      getData: vi.fn(async () => ({
        data: { schema: 7, widgets: [] },
        version: '"1"',
      })),
    })
    const wrapper = await view({ signedIn: true, iam })
    expect(wrapper.text()).toContain('made by a newer version of the console')
    expect(wrapper.text()).not.toContain('Start from the standard dashboard')
    expect(iam.putData).not.toHaveBeenCalled()
  })

  it('offers to start again from a document that is damaged, not from one of another schema', async () => {
    const wrapper = await view({
      signedIn: true,
      iam: fakeIam({
        getData: vi.fn(async () => ({
          data: { widgets: 'x' },
          version: '"1"',
        })),
      }),
    })
    expect(wrapper.text()).toContain('Your saved dashboard cannot be read')
    expect(wrapper.text()).toContain('Start from the standard dashboard')
  })

  it('reports a failed read with a way to try again', async () => {
    const wrapper = await view({
      signedIn: true,
      iam: fakeIam({
        getData: vi.fn(async () => {
          throw new Error('offline')
        }),
      }),
    })
    expect(wrapper.text()).toContain('Your dashboard could not be loaded')
    expect(wrapper.text()).toContain('Try again')
  })
})

describe('OverviewView while editing', () => {
  it('opens the toolbar, keeps the saved dashboard until Save and writes over the version it read', async () => {
    const iam = fakeIam({ getData: vi.fn(async () => stored()) })
    const wrapper = await view({ signedIn: true, iam })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Customise dashboard')!
      .trigger('click')
    expect(wrapper.get('[role="toolbar"]').text()).toContain(
      'Nothing changed yet.',
    )
    expect(iam.putData).not.toHaveBeenCalled()

    await wrapper.get('button[aria-label="Remove Tokens"]').trigger('click')
    expect(wrapper.get('[role="toolbar"]').text()).toContain(
      'You have unsaved changes.',
    )
    await wrapper
      .get('[role="toolbar"]')
      .findAll('button')
      .find((b) => b.text() === 'Save')!
      .trigger('click')
    await flushPromises()
    expect(iam.putData).toHaveBeenCalledWith(
      'console.dashboard',
      expect.anything(),
      { ifMatch: '"3"' },
    )
    expect(wrapper.text()).toContain('Dashboard saved.')
  })

  it('shows the conflict and offers reload or keeping the changes', async () => {
    const { IamError } = await import('@opendatahub/api')
    const iam = fakeIam({
      getData: vi.fn(async () => stored()),
      putData: vi.fn(async () => {
        throw new IamError(412, 'precondition_failed', 'changed')
      }),
    })
    const wrapper = await view({ signedIn: true, iam })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Customise dashboard')!
      .trigger('click')
    await wrapper.get('button[aria-label="Remove Tokens"]').trigger('click')
    await wrapper
      .get('[role="toolbar"]')
      .findAll('button')
      .find((b) => b.text() === 'Save')!
      .trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('This dashboard changed somewhere else')
    expect(wrapper.text()).toContain('Reload saved dashboard')
    expect(wrapper.text()).toContain('Keep my changes')
  })
})

const pinTo = (tool: string, kind: string, payload: unknown) =>
  `/pin#${new URLSearchParams({ v: '1', tool, kind, payload: encodePayload(payload) })}`
const mapPin = pinTo('catalog', 'map', { title: 'Parking', layers: ['a'] })
const drawer = () => document.body.querySelector('[role="dialog"]')
const drawerButton = (name: string) =>
  [...drawer()!.querySelectorAll('button')].find(
    (button) => button.textContent?.trim() === name,
  )

describe('OverviewView linking to the webcomponent store', () => {
  afterEach(() => document.body.replaceChildren())

  async function editing() {
    const wrapper = await view({
      signedIn: true,
      config: { ...config, storeWidgets },
      iam: fakeIam({ getData: withOptIn(true, async () => stored()) }),
    })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Customise dashboard')!
      .trigger('click')
    return wrapper
  }

  // Whether the browser would follow the link: the page's handler has run when the click reaches
  // the document, which then stops happy-dom from navigating the test window.
  async function click(wrapper: Awaited<ReturnType<typeof view>>) {
    let followed = false
    const record = (event: Event) => {
      followed = !event.defaultPrevented
      event.preventDefault()
    }
    document.addEventListener('click', record)
    await wrapper
      .get('[role="toolbar"]')
      .get(`a[href="${storeWidgets.storeUrl}"]`)
      .trigger('click')
    document.removeEventListener('click', record)
    return followed
  }

  const leaveDialog = () =>
    [...document.body.querySelectorAll('[role="dialog"]')].find((dialog) =>
      dialog.textContent?.includes('Leave without saving?'),
    )
  const dialogButton = (name: string) =>
    [...leaveDialog()!.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === name,
    )!

  it('follows Browse widgets in the same tab when nothing is unsaved', async () => {
    const wrapper = await editing()
    const link = wrapper
      .get('[role="toolbar"]')
      .get(`a[href="${storeWidgets.storeUrl}"]`)
    expect(link.attributes('target')).toBeUndefined()
    expect(await click(wrapper)).toBe(true)
    expect(leaveDialog()).toBeUndefined()
  })

  it('asks before leaving unsaved changes: Keep editing stays, Leave goes to the store', async () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    const wrapper = await editing()
    await wrapper.get('button[aria-label="Remove Tokens"]').trigger('click')

    expect(await click(wrapper)).toBe(false)
    await flushPromises()
    expect(leaveDialog()).toBeDefined()
    dialogButton('Keep editing').click()
    await flushPromises()
    expect(leaveDialog()).toBeUndefined()
    expect(assign).not.toHaveBeenCalled()
    expect(wrapper.get('[role="toolbar"]').text()).toContain(
      'You have unsaved changes.',
    )

    expect(await click(wrapper)).toBe(false)
    await flushPromises()
    dialogButton('Leave').click()
    await flushPromises()
    expect(assign).toHaveBeenCalledWith(new URL(storeWidgets.storeUrl).href)
  })
})

describe('OverviewView with a pin link', () => {
  beforeEach(() => {
    mapRole.role = undefined
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ items: [], data: [] })),
    )
  })
  afterEach(() => {
    document.body.replaceChildren()
  })

  it('tells a signed-out visitor what is pinned before asking them to sign in', async () => {
    const wrapper = await view({ signedIn: false, location: mapPin })
    expect(wrapper.text()).toContain('Sign in to pin to your dashboard')
    expect(wrapper.get('[data-testid="pin-signed-out"]').text()).toContain(
      'Parking',
    )
    expect(drawer()).toBeNull()
  })

  it('signs a visitor in back to the same link, its fragment and payload included', async () => {
    const signIn = vi.fn(async () => {})
    const wrapper = await view({ signedIn: false, location: mapPin, signIn })
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'Sign in')!
      .trigger('click')
    expect(signIn).toHaveBeenCalledExactlyOnceWith(mapPin)
  })

  it('still reads a link that carries its parameters in the query', async () => {
    const iam = fakeIam({ getData: vi.fn(async () => stored()) })
    await view({
      signedIn: true,
      location: mapPin.replace('/pin#', '/pin?'),
      iam,
    })
    expect(drawer()!.textContent).toContain('Map with dataset rail')
  })

  it('opens the dashboard in edit mode with the add drawer at the widget, filled in from the link', async () => {
    const iam = fakeIam({ getData: vi.fn(async () => stored()) })
    const wrapper = await view({ signedIn: true, location: mapPin, iam })
    expect(wrapper.find('[role="toolbar"]').exists()).toBe(true)
    const text = drawer()!.textContent
    expect(text).toContain('Add a widget')
    expect(text).toContain('Map with dataset rail')
    expect(text).toContain('From Catalogue.')
    expect(
      (drawer()!.querySelector('input[maxlength="80"]') as HTMLInputElement)
        .value,
    ).toBe('Parking')
    expect(drawerButton('Add to dashboard')).toBeDefined()
    expect(drawerButton('Cancel')).toBeDefined()
    expect(iam.putData).not.toHaveBeenCalled()
  })

  it('adds the widget to the draft on Add, records where it came from and saves only on Save', async () => {
    const iam = fakeIam({ getData: vi.fn(async () => stored()) })
    const wrapper = await view({ signedIn: true, location: mapPin, iam })
    drawerButton('Add to dashboard')!.click()
    await flushPromises()
    expect(drawer()).toBeNull()
    expect(wrapper.text()).toContain('Added to your dashboard.')
    expect(wrapper.get('[role="toolbar"]').text()).toContain(
      'You have unsaved changes.',
    )
    expect(iam.putData).not.toHaveBeenCalled()
    await wrapper
      .get('[role="toolbar"]')
      .findAll('button')
      .find((b) => b.text() === 'Save')!
      .trigger('click')
    await flushPromises()
    const written = vi.mocked(iam.putData).mock.calls[0]![1] as {
      widgets: { type: string; options: { title: string }; pinned?: unknown }[]
    }
    expect(written.widgets.at(-1)).toMatchObject({
      type: 'odh-map-view',
      options: { title: 'Parking' },
      pinned: { tool: 'catalog', kind: 'map' },
    })
  })

  it('adds what the person changed in the form', async () => {
    const iam = fakeIam({ getData: vi.fn(async () => stored()) })
    const wrapper = await view({ signedIn: true, location: mapPin, iam })
    const input = drawer()!.querySelector(
      'input[maxlength="80"]',
    ) as HTMLInputElement
    input.value = 'Parking and charging'
    input.dispatchEvent(new Event('input'))
    await flushPromises()
    drawerButton('Add to dashboard')!.click()
    await flushPromises()
    await wrapper
      .get('[role="toolbar"]')
      .findAll('button')
      .find((b) => b.text() === 'Save')!
      .trigger('click')
    await flushPromises()
    const written = vi.mocked(iam.putData).mock.calls[0]![1] as {
      widgets: { options: { title: string } }[]
    }
    expect(written.widgets.at(-1)!.options.title).toBe('Parking and charging')
  })

  it('leaves the dashboard as it was on Cancel, and a reload does not bring the pin back', async () => {
    const iam = fakeIam({ getData: vi.fn(async () => stored()) })
    const wrapper = await view({ signedIn: true, location: mapPin, iam })
    drawerButton('Cancel')!.click()
    await flushPromises()
    expect(drawer()).toBeNull()
    expect(wrapper.find('[role="toolbar"]').exists()).toBe(false)
    expect(iam.putData).not.toHaveBeenCalled()
    expect(location.pathname).not.toBe('/pin')
  })

  it('makes a Databrowser table view the one link widget it describes', async () => {
    const iam = fakeIam({ getData: vi.fn(async () => stored()) })
    const wrapper = await view({
      signedIn: true,
      iam,
      location: pinTo('databrowser', 'table-view', {
        label: 'Hotels in Merano',
        url: 'https://databrowser.example/dataset/table/tourism/Accommodation?rawfilter=eq(Active,true)',
      }),
    })
    expect(drawer()!.textContent).toContain('From Databrowser.')
    const link = drawer()!.querySelector(
      'a[href^="https://databrowser.example/dataset/table/tourism/Accommodation"]',
    )
    expect(link?.textContent).toContain('Open')
    drawerButton('Add to dashboard')!.click()
    await flushPromises()
    // The test page is as wide as a phone, so the draft is listed by name.
    expect(wrapper.text()).toContain('Hotels in Merano')
  })

  it.each([
    [
      'a tool it does not know',
      '/pin#v=1&tool=evil&kind=chart&payload=e30',
      'This link comes from a tool the console does not know',
    ],
    [
      'a link that is cut',
      '/pin#v=1&tool=catalog&kind=map&payload=%25%25',
      'This link could not be read',
    ],
    [
      'a payload over the limit',
      `/pin#v=1&tool=catalog&kind=map&payload=${'A'.repeat(MAX_PAYLOAD_CHARS + 1)}`,
      'This pin is too large',
    ],
  ])(
    'shows %s inside the drawer, with a way on',
    async (_name, link, title) => {
      const iam = fakeIam({ getData: vi.fn(async () => stored()) })
      const wrapper = await view({ signedIn: true, location: link, iam })
      expect(drawer()!.textContent).toContain(title)
      expect(drawerButton('Add to dashboard')).toBeUndefined()
      expect(drawerButton('Browse all widgets')).toBeDefined()
      expect(wrapper.find('[role="toolbar"]').exists()).toBe(false)
    },
  )

  it('refuses a pin that needs a role the person lacks, and offers to ask', async () => {
    mapRole.role = 'opendatahub-catalog:catalog-editor'
    await view({ signedIn: true, location: mapPin, access: [] })
    expect(drawer()!.textContent).toContain('You do not have access to this')
    expect(drawer()!.textContent).toContain(
      'needs the role opendatahub-catalog:catalog-editor',
    )
    expect(drawer()!.querySelector('odh-map-view')).toBeNull()
    expect(drawerButton('Add to dashboard')).toBeUndefined()
    expect(
      [...drawer()!.querySelectorAll('a')].some(
        (a) => a.textContent === 'Request access',
      ),
    ).toBe(true)
  })

  it('warns about a copy but still lets the person add it', async () => {
    const iam = fakeIam({ getData: vi.fn(async () => stored()) })
    await view({ signedIn: true, location: mapPin, iam })
    drawerButton('Add to dashboard')!.click()
    await flushPromises()
    const second = await view({
      signedIn: true,
      location: mapPin,
      iam: fakeIam({
        getData: vi.fn(async () =>
          stored([
            ...defaultWidgets({ tools: 3 }),
            {
              id: 'm',
              type: 'odh-map-view',
              options: { title: 'Parking', layers: ['a'] },
              layout: {
                lg: { x: 0, y: 9, w: 8, h: 6 },
                md: { x: 0, y: 9, w: 6, h: 6 },
                xs: { x: 0, y: 9, w: 2, h: 6 },
              },
            },
          ]),
        ),
      }),
    })
    expect(drawer()!.textContent).toContain('A widget like this is already')
    expect(drawerButton('Add to dashboard')!.hasAttribute('disabled')).toBe(
      false,
    )
    second.unmount()
  })

  it('keeps a stored map in its place and says so where the environment pins no map element', async () => {
    const map = {
      id: 'm',
      type: 'odh-map-view',
      options: { title: 'Parking', layers: ['parking-stations'] },
      layout: {
        lg: { x: 0, y: 9, w: 8, h: 6 },
        md: { x: 0, y: 9, w: 6, h: 6 },
        xs: { x: 0, y: 9, w: 2, h: 6 },
      },
    }
    configureSpecWidgets({})
    try {
      const wrapper = await view({
        signedIn: true,
        iam: fakeIam({
          getData: vi.fn(async () =>
            stored([...defaultWidgets({ tools: 3 }), map]),
          ),
        }),
      })
      expect(
        wrapper.get('[data-testid="widget-unavailable"]').text(),
      ).toContain('This map is not available in this environment.')
      expect(wrapper.find('odh-map-view').exists()).toBe(false)
    } finally {
      configureSpecWidgets({
        trustedStoreWidgets: { 'odh-map-view': mapElementPin },
      })
    }
  })

  it('does not let a full dashboard take another widget', async () => {
    const base = defaultWidgets({ tools: 3 })[0]!
    const full = Array.from({ length: MAX_WIDGETS }, (_, i) => ({
      ...base,
      id: `w${i}`,
    }))
    await view({
      signedIn: true,
      location: mapPin,
      iam: fakeIam({ getData: vi.fn(async () => stored(full)) }),
    })
    expect(drawer()!.textContent).toContain('the most widgets it can hold')
    expect(drawerButton('Add to dashboard')!.hasAttribute('disabled')).toBe(
      true,
    )
  })

  it('says a damaged dashboard cannot take a pin, instead of replacing it', async () => {
    const iam = fakeIam({
      getData: vi.fn(async () => ({
        data: { schema: 1, widgets: 'damaged' },
        version: '"3"',
      })),
    })
    await view({ signedIn: true, location: mapPin, iam })
    expect(drawer()!.textContent).toContain('cannot be read')
    expect(drawerButton('Add to dashboard')!.hasAttribute('disabled')).toBe(
      true,
    )
    expect(iam.putData).not.toHaveBeenCalled()
  })
})
