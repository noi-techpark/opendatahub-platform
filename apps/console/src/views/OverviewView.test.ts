import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  mountPage,
  catalogAccess,
  fakeIam,
  token,
  tool,
  type PluginOptions,
} from '../../test/support.ts'
import { serialize } from '../dashboard/document.ts'
import { defaultWidgets } from '../dashboard/defaults.ts'
import OverviewView from './OverviewView.vue'

// The widget scripts are the browser's business; the page is tested around them.
vi.mock('../dashboard/loader.ts', () => ({
  loadWidget: () => new Promise<void>(() => undefined),
}))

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

const stored = (widgets = defaultWidgets({ newcomer: false, tools: 3 })) => ({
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
    expect(frames).toEqual(
      expect.arrayContaining(['My tools', 'Your access', 'Tokens']),
    )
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

  it('does not call a person with a role a newcomer', async () => {
    const wrapper = await view({ signedIn: true, access: [catalogAccess] })
    expect(wrapper.find('a[href="/first-access"]').exists()).toBe(false)
  })

  it('summarises the access from the roles IAM reports, linking to the credentials', async () => {
    const wrapper = await view({ signedIn: true, access: [catalogAccess] })
    expect(wrapper.text()).toContain('1 API')
    expect(wrapper.text()).toContain('2 roles')
    expect(wrapper.find('a[href="/credentials"]').exists()).toBe(true)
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
    const widgets = defaultWidgets({ newcomer: false, tools: 3 }).slice(0, 2)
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

  it('announces a pin that was just saved', async () => {
    const wrapper = await view({ signedIn: true, location: '/?pinned=1' })
    expect(wrapper.text()).toContain('Pinned to your dashboard.')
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
