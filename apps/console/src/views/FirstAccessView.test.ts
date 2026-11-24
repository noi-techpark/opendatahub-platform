import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { appPlugins, config } from '../../test/support.ts'
import FirstAccessView from './FirstAccessView.vue'

describe('FirstAccessView', () => {
  it('shows what the person can do now, with a way to discovery, tokens and settings', () => {
    const wrapper = mount(FirstAccessView, {
      global: { plugins: appPlugins({ signedIn: true }) },
    })
    expect(wrapper.get('h1').text()).toBe('Welcome to OpenDataHub')
    const hrefs = wrapper.findAll('a').map((link) => link.attributes('href'))
    expect(hrefs).toContain(config.appUrls.discovery)
    expect(hrefs).toContain('/tokens')
    expect(hrefs).toContain('/settings')
  })
})
