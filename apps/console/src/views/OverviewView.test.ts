import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { appPlugins, tool } from '../../test/support.ts'
import OverviewView from './OverviewView.vue'

afterEach(() => localStorage.clear())

function view(options: { signedIn: boolean; tools: (typeof tool)[] }) {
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

  it('asks an anonymous visitor to sign in', () => {
    const wrapper = view({ signedIn: false, tools: [] })
    expect(wrapper.get('h1').text()).toBe('Overview')
    expect(wrapper.text()).toContain('Sign in to see your tools.')
  })
})
