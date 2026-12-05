import type { StoredData } from '@opendatahub/api'
import { encodePayload } from '@opendatahub/pin'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { config, fakeIam, mountPage } from '../../test/support.ts'
import type { PluginOptions } from '../../test/support.ts'
import {
  carsharingHash,
  carsharingId,
  descriptor,
  storedSettings,
  storeWidgets,
  withOptIn,
} from '../../test/store.ts'
import { serialize } from '../dashboard/document.ts'
import type { PlacedWidget } from '../dashboard/types.ts'
import OverviewView from './OverviewView.vue'

vi.mock('../dashboard/loader.ts', () => ({
  loadWidget: () => new Promise<void>(() => undefined),
  loadStoreScripts: () => new Promise<void>(() => undefined),
}))

const cell = (x: number, y: number, w: number, h: number) => ({ x, y, w, h })
const placed = (
  id: string,
  type: string,
  at: ReturnType<typeof cell>,
  extra: Partial<PlacedWidget> = {},
): PlacedWidget => ({
  id,
  type,
  options: {},
  layout: { lg: at, md: cell(0, at.y, 6, at.h), xs: cell(0, at.y, 2, at.h) },
  ...extra,
})
const storeRef = {
  id: carsharingId,
  version: 'c577cd12',
  tag: 'carsharing-widget',
  integrity: [carsharingHash],
  title: 'Carsharing',
}
const stored = (widgets: PlacedWidget[]) => ({
  data: JSON.parse(JSON.stringify(serialize(widgets, []))),
  version: '"3"',
})
const two = [
  placed('tok', 'console.tokens', cell(0, 0, 8, 4)),
  placed('txt', 'console.text', cell(8, 0, 4, 2)),
]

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
  // The grid measures its container; give it the width of a desktop.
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

async function view(
  options: Partial<PluginOptions> & {
    widgets?: PlacedWidget[]
    /** Whether the person turned store widgets on; read only while the switch is on. */
    optedIn?: boolean
  },
) {
  const iam = fakeIam({
    getData: withOptIn(options.optedIn ?? true, async () =>
      stored(options.widgets ?? two),
    ),
  })
  const wrapper = await mountPage(OverviewView, {
    signedIn: true,
    iam,
    ...options,
  })
  await flushPromises()
  await flushPromises()
  return { wrapper, iam }
}

const button = (name: string) =>
  [...document.querySelectorAll('button')].find(
    (b) =>
      b.textContent?.trim() === name || b.getAttribute('aria-label') === name,
  ) as HTMLButtonElement | undefined

async function click(name: string) {
  const target = button(name)
  if (!target) throw new Error(`no button ${name}`)
  target.click()
  await flushPromises()
}

const showTab = async (name: string) => {
  const tab = [...rail()!.querySelectorAll('[role="tab"]')].find(
    (candidate) => candidate.textContent?.trim() === name,
  )!
  tab.dispatchEvent(
    new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }),
  )
  await flushPromises()
}

const rail = () =>
  document
    .querySelector('[data-testid="add-widget-rail"]')
    ?.closest('[role="dialog"]')
const widgetIds = () =>
  [...document.querySelectorAll('[data-widget-id]')].map((el) =>
    el.getAttribute('data-widget-id'),
  )

describe('adding a trusted widget in place', () => {
  it('opens the rail from the toolbar, lists the console widgets only, marks none as trusted and offers no store', async () => {
    await view({})
    await click('Customise dashboard')
    await click('Add widget')
    expect(rail()!.getAttribute('aria-modal')).not.toBe('true')
    expect(
      document.querySelector('[data-testid="store-browse-card"]'),
    ).toBeNull()
    expect(rail()!.textContent).not.toContain('Trusted')
    expect(rail()!.textContent).not.toContain('Default size')
    expect(rail()!.textContent).not.toContain('Browse widgets')
    expect(button('Place Text in the dashboard')).toBeDefined()
  })

  it('puts the chosen widget into the grid as New, scrolls to it, and removes it on Cancel', async () => {
    await view({})
    await click('Customise dashboard')
    await click('Add widget')
    await click('Place Tokens in the dashboard')
    expect(widgetIds()).toHaveLength(3)
    expect(document.body.textContent).toContain('New')
    await vi.waitFor(
      () => expect(Element.prototype.scrollIntoView).toHaveBeenCalled(),
      { timeout: 3000 },
    )
    expect(rail()!.textContent).toContain('Size')
    expect(rail()!.textContent).toContain('Basics')
    ;[...rail()!.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Cancel')!
      .click()
    await flushPromises()
    expect(widgetIds()).toEqual(['tok', 'txt'])
    expect(rail() ?? null).toBeNull()
  })

  it('keeps it on Add to dashboard, offers Undo, and saves it with the toolbar', async () => {
    const { iam } = await view({})
    await click('Customise dashboard')
    await click('Add widget')
    await click('Place Tokens in the dashboard')
    await click('Large')
    await click('Add to dashboard')
    expect(document.body.textContent).toContain(
      'Tokens added. Save the dashboard to keep it.',
    )
    await click('Save')
    const sent = (iam.putData as ReturnType<typeof vi.fn>).mock
      .calls[0]![1] as {
      widgets: PlacedWidget[]
    }
    expect(sent.widgets.map((w) => w.type)).toEqual([
      'console.tokens',
      'console.text',
      'console.tokens',
    ])
  })

  it('locks the other widgets while one is pending, so Cancel keeps every earlier change', async () => {
    const { iam } = await view({})
    await click('Customise dashboard')
    await click('Remove Text')
    await click('Add widget')
    await click('Place Text in the dashboard')
    const tokens = document.querySelector('[data-widget-id="tok"]')!
    expect(tokens.hasAttribute('data-locked')).toBe(true)
    expect(tokens.hasAttribute('inert')).toBe(true)
    expect(button('Remove Tokens')).toBeUndefined()
    expect(button('Configure Tokens')).toBeUndefined()
    ;[...rail()!.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Cancel')!
      .click()
    await flushPromises()
    expect(widgetIds()).toEqual(['tok'])
    expect(
      document
        .querySelector('[data-widget-id="tok"]')!
        .hasAttribute('data-locked'),
    ).toBe(false)
    await click('Undo')
    expect(widgetIds()).toEqual(['tok', 'txt'])
    expect(iam.putData).not.toHaveBeenCalled()
  })

  it('offers Add here in a free area and the Add widget tile at the end', async () => {
    await view({})
    await click('Customise dashboard')
    expect(
      document.querySelector('[data-testid="add-widget-tile"]'),
    ).not.toBeNull()
    await click('Add a widget here: column 9, row 3, 4 × 2 free')
    await click('Place Tokens in the dashboard')
    await showTab('Advanced')
    expect(rail()!.textContent).toContain('Row 3, column 9')
  })
})

describe('store widgets switched on', () => {
  const on = { ...config, storeWidgets }
  const link = `/add?${new URLSearchParams({
    v: '1',
    source: 'store',
    id: carsharingId,
    version: 'c577cd12',
    options: encodePayload({ language: 'de', showAvailability: 'true' }),
  })}`

  it('offers Browse widgets in the toolbar and the store card on top of the rail, in the same tab', async () => {
    await view({ config: on })
    await click('Customise dashboard')
    const browse = [...document.querySelectorAll('a')].filter(
      (a) => a.getAttribute('href') === storeWidgets.storeUrl,
    )
    expect(browse.length).toBeGreaterThan(0)
    expect(browse.every((a) => !a.hasAttribute('target'))).toBe(true)
    await click('Add widget')
    const card = rail()!.querySelector('[data-testid="store-browse-card"]')!
    expect(card.textContent).toContain('Browse widgets')
    const first = rail()!.querySelector('[aria-label^="Place "]')!
    expect(
      card.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('folds the rail into a bar that keeps Add to dashboard, and restores it, the draft kept', async () => {
    await view({})
    await click('Customise dashboard')
    await click('Add widget')
    await click('Place Tokens in the dashboard')
    await click('Minimize, to see the dashboard under it')
    const bar = document.querySelector('[data-testid="add-widget-bar"]')!
    expect(bar.textContent).toContain('Adding Tokens')
    expect(bar.textContent).toContain('Add to dashboard')
    expect(widgetIds()).toHaveLength(3)
    ;(bar.querySelector('[data-expand]') as HTMLElement).click()
    await flushPromises()
    expect(document.querySelector('[data-testid="add-widget-bar"]')).toBeNull()
    expect(rail()!.textContent).toContain('Size')
  })

  it('asks for confirmation with the script, the hash and the risks before anything is added', async () => {
    const { iam } = await view({ config: on, location: link })
    const dialog = document.querySelector('[data-testid="store-confirm"]')!
    expect(dialog.textContent).toContain(
      `https://cdn.webcomponents.opendatahub.testingmachine.eu/dist/${carsharingId}/c577cd12/carsharing.min.js`,
    )
    expect(dialog.textContent).toContain(carsharingHash)
    expect(dialog.textContent).toContain('Risky')
    expect(dialog.textContent).toContain('language = de')
    expect(
      document.querySelector('[role="dialog"] input[type="checkbox"]'),
    ).toBeNull()
    expect(button('Trust and continue')!.disabled).toBe(false)
    expect(
      dialog
        .querySelector('[data-testid="store-details"] button[aria-expanded]')!
        .getAttribute('aria-expanded'),
    ).toBe('false')
    await vi.waitFor(() =>
      expect(document.activeElement?.textContent?.trim()).toBe('Cancel'),
    )
    expect(fetcher).toHaveBeenCalledWith(
      expect.stringContaining(
        `/webcomponent/${carsharingId}/descriptor/c577cd12`,
      ),
      expect.anything(),
    )
    expect(iam.putData).not.toHaveBeenCalled()
  })

  it('refuses a link to a blocked version with the reason, and reads nothing from the store', async () => {
    const blocked = {
      ...config,
      storeWidgets: {
        ...storeWidgets,
        blocked: [
          { id: carsharingId, version: 'c577cd12', reason: 'Withdrawn.' },
        ],
      },
    }
    await view({ config: blocked, location: link })
    expect(document.querySelector('[data-testid="store-confirm"]')).toBeNull()
    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.textContent).toContain('has blocked this widget')
    expect(dialog.textContent).toContain('Reason given: Withdrawn.')
    expect(button('Trust and continue')).toBeUndefined()
    expect(fetcher).not.toHaveBeenCalledWith(
      expect.stringContaining('/descriptor/'),
      expect.anything(),
    )
  })

  it('opens the add flow prefilled after the person trusts the version', async () => {
    await view({ config: on, location: link })
    await click('Trust and continue')
    expect(document.querySelector('[data-testid="store-confirm"]')).toBeNull()
    expect(rail()!.textContent).toContain('Carsharing')
    expect(rail()!.textContent).toContain('From the webcomponent store · by')
    expect(rail()!.textContent).not.toContain('Trusted')
    expect(rail()!.querySelector('button[data-risky]')).not.toBeNull()
    expect(
      document.querySelector('[data-widget-id] [data-risky]'),
    ).not.toBeNull()
    expect(
      document.querySelector(
        'iframe[sandbox="allow-scripts allow-same-origin"]',
      ),
    ).not.toBeNull()
  })

  it('lists only the options the widget will get, and refuses a link with another parameter', async () => {
    const extra = `/add?${new URLSearchParams({
      v: '1',
      source: 'store',
      id: carsharingId,
      version: 'c577cd12',
      options: encodePayload({ language: 'de', unknown: 'x'.repeat(300) }),
    })}`
    await view({ config: on, location: extra })
    const listed = [
      ...document.querySelectorAll('[data-testid="store-confirm-option"]'),
    ].map((item) => item.textContent?.trim())
    expect(listed).toEqual(['language = de'])
    document.body.replaceChildren()
    await view({ config: on, location: `${link}&script=x.js` })
    expect(document.body.textContent).toContain(
      'The link carries a parameter the console does not expect',
    )
  })

  it('reads a second link that arrives while the first is asked', async () => {
    fetcher.mockImplementation(async (url: string) => {
      const version = /\/descriptor\/([^/?]+)/.exec(String(url))?.[1]
      return version
        ? Response.json(descriptor({ versionTag: version }))
        : Response.json({ items: [], data: [] })
    })
    const { wrapper } = await view({ config: on, location: link })
    expect(document.body.textContent).toContain('c577cd12')
    await wrapper.vm.$router.push(link.replace('c577cd12', 'd123'))
    await flushPromises()
    expect(fetcher).toHaveBeenCalledWith(
      expect.stringContaining('/descriptor/d123'),
      expect.anything(),
    )
    expect(document.body.textContent).toContain('d123')
  })

  it('says why a full dashboard cannot take the widget, and adds nothing', async () => {
    const full = Array.from({ length: 24 }, (_, index) =>
      placed(`w${index}`, 'console.text', cell((index % 3) * 4, index, 4, 1)),
    )
    const { iam } = await view({ config: on, location: link, widgets: full })
    await click('Trust and continue')
    const refusal = document.querySelector(
      '[data-testid="store-confirm-refusal"]',
    )!
    expect(refusal.textContent).toContain('holds the most widgets it can (24)')
    expect(button('Trust and continue')!.disabled).toBe(true)
    expect(widgetIds()).toHaveLength(24)
    expect(rail() ?? null).toBeNull()
    expect(iam.putData).not.toHaveBeenCalled()
  })

  it('outlines the risky widgets and dims the rest on Highlight risky', async () => {
    await view({
      config: on,
      widgets: [
        ...two,
        placed('s', 'store', cell(0, 4, 6, 4), { store: storeRef }),
      ],
    })
    await click('Customise dashboard')
    const toggle = [...document.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Highlight risky'),
    )!
    expect(toggle.textContent).toContain('1')
    toggle.click()
    await flushPromises()
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    expect(document.querySelector('[data-widget-id="s"]')!.className).toContain(
      'ring-warning',
    )
    expect(
      document.querySelector('[data-widget-id="tok"]')!.className,
    ).toContain('opacity-40')
  })
})

describe('store widgets switched on, but not for this person', () => {
  const on = { ...config, storeWidgets }
  const link = `/add?${new URLSearchParams({
    v: '1',
    source: 'store',
    id: carsharingId,
    version: 'c577cd12',
  })}`
  const withStore = [
    ...two,
    placed('s', 'store', cell(0, 4, 6, 4), { store: storeRef }),
  ]

  it('offers no Browse widgets', async () => {
    await view({ config: on, optedIn: false })
    await click('Customise dashboard')
    await click('Add widget')
    expect(document.body.textContent).not.toContain('Browse widgets')
    expect(
      [...document.querySelectorAll('a')].some(
        (a) => a.getAttribute('href') === storeWidgets.storeUrl,
      ),
    ).toBe(false)
  })

  it('refuses the link, says why and how to opt in, keeps the link and reads nothing from the store', async () => {
    const { wrapper, iam } = await view({
      config: on,
      optedIn: false,
      location: link,
    })
    const refused = document.querySelector('[data-testid="store-refused"]')!
    expect(refused.getAttribute('data-state')).toBe('opted-out')
    expect(refused.textContent).toContain(
      'Store widgets are off for your account',
    )
    expect(refused.textContent).toContain('so you turn them on yourself first')
    expect(refused.textContent).not.toContain('OPENDATAHUB_')
    expect(refused.textContent).not.toContain('Trusted widgets')
    expect(
      [...refused.querySelectorAll('button, a')].map((b) =>
        b.textContent?.trim(),
      ),
    ).toEqual(['Turn on in your profile', 'Not now'])
    const toDangerZone = [...refused.querySelectorAll('a')].find(
      (a) => a.textContent?.trim() === 'Turn on in your profile',
    )!
    expect(toDangerZone.getAttribute('href')).toBe(
      `/profile?${new URLSearchParams({ return: link })}#danger-zone`,
    )
    expect(wrapper.vm.$route.fullPath).toBe(link)
    expect(fetcher).not.toHaveBeenCalledWith(
      expect.stringContaining('/descriptor/'),
      expect.anything(),
    )
    expect(iam.putData).not.toHaveBeenCalled()
  })

  it('waits quietly for the opt-in, then asks to confirm the link', async () => {
    let answer!: (value: StoredData) => void
    const iam = fakeIam({
      getData: vi.fn((namespace: string) =>
        namespace === 'console.settings'
          ? new Promise<StoredData | undefined>((resolve) => (answer = resolve))
          : Promise.resolve(stored(two)),
      ),
    })
    await mountPage(OverviewView, {
      signedIn: true,
      iam,
      config: on,
      location: link,
    })
    await flushPromises()
    expect(
      document
        .querySelector('[data-testid="store-gate-notice"]')!
        .getAttribute('data-state'),
    ).toBe('checking')
    expect(document.querySelector('[data-testid="store-refused"]')).toBeNull()
    expect(fetcher).not.toHaveBeenCalledWith(
      expect.stringContaining('/descriptor/'),
      expect.anything(),
    )
    answer(storedSettings(true))
    await flushPromises()
    await flushPromises()
    expect(
      document.querySelector('[data-testid="store-confirm"]'),
    ).not.toBeNull()
  })

  it('keeps a saved store widget in place, disabled, unread, and still finds it with Highlight risky', async () => {
    await view({ config: on, optedIn: false, widgets: withStore })
    const off = document.querySelector('[data-testid="store-gate-notice"]')!
    expect(off.getAttribute('data-state')).toBe('opted-out')
    expect(off.textContent).toContain('Danger zone')
    expect(document.querySelector('iframe')).toBeNull()
    expect(fetcher).not.toHaveBeenCalledWith(
      expect.stringContaining('/descriptor/'),
      expect.anything(),
    )
    await click('Customise dashboard')
    const toggle = [...document.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Highlight risky'),
    )!
    toggle.click()
    await flushPromises()
    expect(document.querySelector('[data-widget-id="s"]')!.className).toContain(
      'ring-warning',
    )
  })
})

describe('an Add to console link while signed out', () => {
  it('asks to sign in, keeps the link and reads nothing from the store', async () => {
    const link = `/add?${new URLSearchParams({
      v: '1',
      source: 'store',
      id: carsharingId,
      version: 'c577cd12',
    })}`
    const { wrapper } = await view({
      signedIn: false,
      config: { ...config, storeWidgets },
      location: link,
    })
    expect(
      document.querySelector('[data-testid="store-signed-out"]'),
    ).not.toBeNull()
    expect(button('Sign in')).toBeDefined()
    expect(wrapper.vm.$route.fullPath).toBe(link)
    expect(fetcher).not.toHaveBeenCalledWith(
      expect.stringContaining('/descriptor/'),
      expect.anything(),
    )
  })
})

describe('store widgets switched off', () => {
  it('refuses the link with an explanation and reads nothing from the store', async () => {
    const { iam } = await view({
      location: `/add?v=1&source=store&id=${carsharingId}&version=c577cd12`,
    })
    const refused = document.querySelector('[data-testid="store-refused"]')!
    expect(refused.getAttribute('data-state')).toBe('off')
    expect(refused.textContent).toContain(
      'Store widgets are not available here',
    )
    expect(refused.textContent).not.toContain('Danger zone')
    expect(refused.textContent).not.toContain('OPENDATAHUB_')
    expect(fetcher).not.toHaveBeenCalledWith(
      expect.stringContaining('/descriptor/'),
      expect.anything(),
    )
    expect(iam.putData).not.toHaveBeenCalled()
  })

  it('offers no Browse widgets', async () => {
    await view({})
    await click('Customise dashboard')
    await click('Add widget')
    expect(document.body.textContent).not.toContain('Browse widgets')
  })

  it('keeps a saved store widget in place, disabled, and does not load it', async () => {
    const { iam } = await view({
      widgets: [
        ...two,
        placed('s', 'store', cell(0, 4, 6, 4), { store: storeRef }),
      ],
    })
    expect(
      document
        .querySelector('[data-testid="store-gate-notice"]')!
        .getAttribute('data-state'),
    ).toBe('off')
    expect(document.querySelector('iframe')).toBeNull()
    expect(iam.getData).not.toHaveBeenCalledWith('console.settings')
  })
})
