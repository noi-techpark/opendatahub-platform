import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import {
  appPlugins,
  catalogAccess,
  tool,
  type PluginOptions,
} from '../../test/support.ts'
import OverviewView from './OverviewView.vue'

afterEach(() => localStorage.clear())

function view(options: PluginOptions) {
  return mount(OverviewView, { global: { plugins: appPlugins(options) } })
}

describe('OverviewView', () => {
  it('greets the person by the name IAM gives and lists their tools', async () => {
    const wrapper = view({ signedIn: true, tools: [tool] })
    await flushPromises()
    expect(wrapper.get('h1').text()).toBe('Welcome, Edda Editor')
    const link = wrapper.get('a')
    expect(link.text()).toBe('Catalog backoffice')
    expect(link.attributes('href')).toBe(tool.url)
  })

  it('says so when there are no tools', async () => {
    const wrapper = view({ signedIn: true, tools: [] })
    await flushPromises()
    expect(wrapper.text()).toContain('No tools are available to you yet.')
  })

  it('shows the roles per API, the inherited ones apart', async () => {
    const wrapper = view({ signedIn: true, access: [catalogAccess] })
    await flushPromises()
    const panel = wrapper.get('section[aria-labelledby="access-heading"]')
    expect(panel.get('h3').text()).toBe('Catalog')
    const tags = panel.findAll('li li')
    expect(tags.map((tag) => tag.text())).toEqual([
      'catalog-editor',
      'catalog-basic',
    ])
    expect(tags[1]!.get('[title]').attributes('title')).toBe(
      'Included in every token you create',
    )
    expect(tags[0]!.find('[title]').exists()).toBe(false)
  })

  it('sends a person with no tool and no role to the first-access page', async () => {
    const wrapper = view({ signedIn: true })
    await flushPromises()
    expect(wrapper.text()).toContain('You do not hold a role on any API yet.')
    const link = wrapper.get('a[href="/first-access"]')
    expect(link.text()).toBe('New here? See what you can do.')
  })

  it('does not call a person with a role a newcomer', async () => {
    const wrapper = view({ signedIn: true, access: [catalogAccess] })
    await flushPromises()
    expect(wrapper.find('a[href="/first-access"]').exists()).toBe(false)
  })

  it('links to the settings and the tokens', async () => {
    const wrapper = view({ signedIn: true })
    await flushPromises()
    expect(wrapper.find('a[href="/settings"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/tokens"]').exists()).toBe(true)
  })

  it('asks an anonymous visitor to sign in', () => {
    const wrapper = view({ signedIn: false, tools: [] })
    expect(wrapper.get('h1').text()).toBe('Overview')
    expect(wrapper.text()).toContain('Sign in to see your tools.')
  })
})
