import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import {
  appPlugins,
  catalogAccess,
  fakeIam,
  token,
  tool,
  type PluginOptions,
} from '../../test/support.ts'
import OverviewView from './OverviewView.vue'

afterEach(() => localStorage.clear())

function view(options: PluginOptions) {
  return mount(OverviewView, { global: { plugins: appPlugins(options) } })
}

describe('OverviewView', () => {
  it('welcomes the person back by their first name', async () => {
    const wrapper = view({ signedIn: true })
    await flushPromises()
    expect(wrapper.get('h1').text()).toBe('Welcome back, Edda')
  })

  it('shows each tool as a card with its wordmark and an Open button', async () => {
    const wrapper = view({ signedIn: true, tools: [tool] })
    await flushPromises()
    const card = wrapper.get('section[aria-labelledby="my-tools"] li')
    expect(card.text()).toContain('Catalog')
    expect(card.text()).toContain('backoffice')
    const link = card.get('a')
    expect(link.text()).toBe('Open ↗')
    expect(link.attributes('href')).toBe(tool.url)
    expect(link.attributes('aria-label')).toBe('Open Catalog backoffice')
  })

  it('describes a tool in the language shown, else in English, else by its host', async () => {
    const wrapper = view({ signedIn: true, tools: [tool] })
    await flushPromises()
    expect(
      wrapper.get('section[aria-labelledby="my-tools"] li').text(),
    ).toContain('Edit the catalog.')
    const bare = view({
      signedIn: true,
      tools: [{ ...tool, description: {} }],
    })
    await flushPromises()
    expect(bare.get('section[aria-labelledby="my-tools"] li').text()).toContain(
      'backoffice.example',
    )
  })

  it('does not read the APIs, which only the credentials need', async () => {
    const iam = fakeIam()
    view({ signedIn: true, iam })
    await flushPromises()
    expect(iam.apis).not.toHaveBeenCalled()
    expect(iam.listTokens).toHaveBeenCalled()
  })

  it('survives a tool whose URL is malformed', async () => {
    const wrapper = view({
      signedIn: true,
      tools: [{ ...tool, url: 'not a url', description: {} }],
    })
    await flushPromises()
    expect(wrapper.get('h1').text()).toContain('Welcome back')
  })

  it('says so when there are no tools, and points a newcomer to the first-access page', async () => {
    const wrapper = view({ signedIn: true })
    await flushPromises()
    expect(wrapper.text()).toContain('No tools are available to you yet.')
    expect(wrapper.get('a[href="/first-access"]').text()).toBe(
      'New here? See what you can do.',
    )
  })

  it('points a person with only open tools and no role to the first-access page', async () => {
    const wrapper = view({
      signedIn: true,
      tools: [{ ...tool, open: true }],
    })
    await flushPromises()
    expect(wrapper.find('a[href="/first-access"]').exists()).toBe(true)
  })

  it('does not call a person with a role a newcomer', async () => {
    const wrapper = view({ signedIn: true, access: [catalogAccess] })
    await flushPromises()
    expect(wrapper.find('a[href="/first-access"]').exists()).toBe(false)
  })

  it('summarises the access from the roles IAM reports, linking to the credentials', async () => {
    const wrapper = view({ signedIn: true, access: [catalogAccess] })
    await flushPromises()
    const text = wrapper.text()
    expect(text).toContain('1 API')
    expect(text).toContain('2 roles')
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
    const wrapper = view({ signedIn: true, iam })
    await flushPromises()
    const text = wrapper.text()
    expect(text).toContain('forever')
    expect(text).toContain('no expiry')
    expect(text).toContain('expires in 3 days')
    expect(text).toContain('expires 03.2030')
  })

  it('shows nothing that does not exist yet, no usage, notifications or requests', async () => {
    const wrapper = view({ signedIn: true })
    await flushPromises()
    const text = wrapper.text()
    expect(text).not.toMatch(
      /usage|notifications|requests|later|\d+k|RPS|unread/i,
    )
  })

  it('asks an anonymous visitor to sign in', () => {
    const wrapper = view({ signedIn: false })
    expect(wrapper.get('h1').text()).toBe('Overview')
    expect(wrapper.text()).toContain('Sign in to see your tools.')
  })
})
