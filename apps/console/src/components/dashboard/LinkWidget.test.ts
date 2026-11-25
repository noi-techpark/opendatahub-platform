import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { appPlugins } from '../../../test/support.ts'
import LinkWidget from './LinkWidget.vue'

function link(options: Record<string, unknown>) {
  return mount(LinkWidget, {
    props: { options },
    global: { plugins: appPlugins({ signedIn: true }) },
  })
}

describe('LinkWidget', () => {
  it('is a button to the address, whatever the address is', () => {
    const wrapper = link({
      label: 'Read the guide',
      url: 'https://docs.opendatahub.com/guide',
    })
    const anchor = wrapper.get('a')
    expect(anchor.attributes('href')).toBe('https://docs.opendatahub.com/guide')
    expect(anchor.text()).toBe('Read the guide')
  })

  it('opens another site in a new tab that cannot reach back, with the arrow', () => {
    const wrapper = link({ url: 'https://docs.opendatahub.com/guide' })
    const anchor = wrapper.get('a')
    expect(anchor.attributes('target')).toBe('_blank')
    expect(anchor.attributes('rel')).toBe('noopener noreferrer')
    expect(wrapper.find('svg').exists()).toBe(true)
  })

  it('opens a mail address too', () => {
    const wrapper = link({ url: 'mailto:help@opendatahub.com' })
    const anchor = wrapper.get('a')
    expect(anchor.attributes('href')).toBe('mailto:help@opendatahub.com')
    expect(anchor.attributes('target')).toBeUndefined()
    expect(wrapper.find('svg').exists()).toBe(false)
  })

  it('says what a link says when the button has no label', () => {
    expect(link({ url: 'https://opendatahub.com' }).get('a').text()).toBe(
      'Open',
    )
  })

  it('shows the description above the button, and no placeholder when it is empty', () => {
    const described = link({
      description: 'Everything about the platform.',
      url: 'https://opendatahub.com',
    })
    expect(described.get('p').text()).toBe('Everything about the platform.')
    const bare = link({ description: '   ', url: 'https://opendatahub.com' })
    expect(bare.findAll('p')).toHaveLength(0)
  })

  it('has no link, and says where to set one, while there is no address', () => {
    const wrapper = link({ label: 'Soon' })
    expect(wrapper.find('a').exists()).toBe(false)
    expect(wrapper.get('button').attributes('disabled')).toBeDefined()
    expect(wrapper.get('p').text()).toBe(
      'Set the address in the widget options.',
    )
  })

  it.each(['javascript:alert(1)', 'data:text/html,x', 'not an address'])(
    'refuses %s and says so',
    (url) => {
      const wrapper = link({ url })
      expect(wrapper.find('a').exists()).toBe(false)
      expect(wrapper.get('p').text()).toContain('not valid')
    },
  )
})
