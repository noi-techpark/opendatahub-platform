import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { appPlugins, fakeCatalog, summary } from '../../../test/support.ts'
import DatasetResultCard from './DatasetResultCard.vue'

function card(dataset: object, language: 'en' | 'it' = 'en') {
  const { plugins } = appPlugins(fakeCatalog({}), language)
  return mount(DatasetResultCard, {
    props: { dataset: { ...summary, ...dataset } as never },
    global: { plugins },
  })
}

describe('DatasetResultCard', () => {
  it('shows the title as the one link of the card, the labels and the footer', () => {
    const wrapper = card({})
    const link = wrapper.get('a')
    expect(link.text()).toBe('Parking stations')
    expect(link.attributes('href')).toBe('/datasets/parking-stations')
    expect(wrapper.findAll('a')).toHaveLength(1)
    const text = wrapper.text()
    expect(text).toContain('Mobility')
    expect(text).toContain('Open')
    expect(text).not.toContain('Core')
    expect(text).toContain('Realtime')
    expect(text).not.toContain('Static')
    expect(text).toContain('4 distributions')
    expect(text).toContain('GTFS')
    expect(text).toContain('Updated 24 Nov 2026')
    expect(text).toContain('Data from 2019')
  })

  it('shows the lifecycle only when the dataset is not supported', () => {
    expect(card({ lifecycle: 'supported' }).text()).not.toContain('Core')
    const beta = card({ lifecycle: 'beta' }).text()
    expect(beta).toMatch(/R&D|Beta|Experimental/i)
    expect(card({ lifecycle: 'deprecated' }).text()).toMatch(/Deprecated/i)
  })

  it('has no bookmark, bell or preview, which this app leaves out', () => {
    expect(card({}).findAll('button')).toHaveLength(0)
  })

  it('says upon request for closed data and leaves out what the dataset does not have', () => {
    const wrapper = card({
      closed: true,
      lifecycle: undefined,
      standards: ['gtfs'],
      natures: ['static'],
      distributionCount: 1,
      modified: undefined,
      temporal: undefined,
    })
    const text = wrapper.text()
    expect(text).toContain('Upon request')
    expect(text).not.toContain('Realtime')
    expect(text).not.toContain('Archive')
    expect(text).not.toContain('Core')
    expect(text).toContain('1 distribution')
    expect(text).not.toContain('Updated')
    expect(text).not.toContain('Data from')
  })

  it('tags the natures that are special and leaves out static, the default', () => {
    const both = card({ natures: ['static', 'archive', 'realtime'] }).text()
    expect(both).toContain('Realtime')
    expect(both).toContain('Archive')
    expect(both).not.toContain('Static')
    const archive = card({ natures: ['archive'] }).text()
    expect(archive).toContain('Archive')
    expect(archive).not.toContain('Realtime')
  })

  it('does not call a time series dataset realtime', () => {
    const text = card({
      standards: ['opendatahub-timeseries'],
      natures: ['static'],
    }).text()
    expect(text).not.toContain('Realtime')
    expect(text).not.toContain('Time series')
  })

  it('reads the catalog text in the language of the page', () => {
    const wrapper = card({}, 'it')
    expect(wrapper.get('a').text()).toBe('Stazioni di parcheggio')
    expect(wrapper.get('h3').attributes('lang')).toBe('it')
    expect(wrapper.get('article').attributes('lang')).toBeUndefined()
    expect(wrapper.text()).toContain('Mobilità')
    expect(wrapper.text()).toContain('Tempo reale')
  })
})
