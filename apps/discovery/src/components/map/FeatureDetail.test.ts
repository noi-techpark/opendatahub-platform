import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { appPlugins, fakeCatalog } from '../../../test/support.ts'
import FeatureDetail from './FeatureDetail.vue'

function render(props: object) {
  const { plugins } = appPlugins(fakeCatalog({}))
  return mount(FeatureDetail, {
    props: { title: 'Via Piave', properties: undefined, ...props },
    global: { plugins },
  })
}

describe('FeatureDetail', () => {
  it('shows the title and the attributes of the record, labelled', () => {
    const wrapper = render({
      properties: { id: 'st-1', address: 'Via Roma 1', kind: 'bike', count: 1 },
    })
    expect(wrapper.get('h3').text()).toBe('Via Piave')
    const terms = wrapper.findAll('dt').map((dt) => dt.text())
    expect(terms).toEqual(['Id', 'Address'])
    expect(wrapper.text()).toContain('Via Roma 1')
    expect(wrapper.text()).not.toContain('bike')
  })

  it('writes the time of a live vehicle as a date', () => {
    const wrapper = render({ properties: { timestamp: 1795642161 } })
    expect(wrapper.get('dd').text()).toBe('25 Nov 2026, 21:29 UTC')
  })

  it('has no list for a feature without attributes, and no link without a source', () => {
    const wrapper = render({ properties: { title: 'x' } })
    expect(wrapper.find('dl').exists()).toBe(false)
    expect(wrapper.find('a').exists()).toBe(false)
  })

  it('names the distribution of the feature and links to it', () => {
    const wrapper = render({
      source: { title: 'Bike sharing Merano', href: '/distributions/a.b' },
    })
    expect(wrapper.text()).toContain('Bike sharing Merano')
    const link = wrapper.get('a')
    expect(link.attributes('href')).toBe('/distributions/a.b')
    expect(link.text()).toBe('Open this distribution')
  })
})
