import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { appPlugins, fakeCatalog } from '../../test/support.ts'
import DiscoveryFooter from './DiscoveryFooter.vue'

describe('DiscoveryFooter', () => {
  it('has real links only', () => {
    const { plugins } = appPlugins(fakeCatalog({}))
    const wrapper = mount(DiscoveryFooter, { global: { plugins } })
    const footer = wrapper.get('footer')
    const links = footer.findAll('a').map((a) => a.attributes('href'))
    expect(links).toContain('/')
    expect(links).toContain('/changelog')
    expect(links).toContain('https://docs.example')
    expect(links).toContain('https://console.example')
    expect(links).toContain('mailto:help@example.org')
    expect(links.every((href) => href && href !== '#')).toBe(true)
    expect(footer.text()).not.toMatch(/Privacy|Terms/)
  })
})
