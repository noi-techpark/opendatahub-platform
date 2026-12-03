import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { appPlugins, fakeCatalog } from '../../../test/support.ts'
import OtherDistributions from './OtherDistributions.vue'

const others = Array.from({ length: 12 }, (_, index) => ({
  id: `d.other${index}`,
  title: { en: `Other ${index}` },
  standard: { name: 'gtfs' },
  nature: 'static',
}))

function card(wide: boolean) {
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: wide,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
  const { plugins } = appPlugins(fakeCatalog({}))
  return mount(OtherDistributions, {
    props: { distributions: others as never },
    global: { plugins },
  })
}

describe('OtherDistributions', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('lists every other distribution as a link', () => {
    expect(card(true).findAll('a')).toHaveLength(12)
  })

  it('scrolls inside a fixed height beside the content, reachable by keyboard and named', () => {
    const region = card(true).get('[role="region"]')
    expect(region.attributes('tabindex')).toBe('0')
    expect(region.attributes('aria-label')).toBe(
      'Other distributions of this dataset',
    )
    expect(region.classes()).toEqual(
      expect.arrayContaining(['lg:max-h-80', 'lg:overflow-y-auto']),
    )
  })

  it('adds no tab stop and no landmark where it stacks under the content', () => {
    const wrapper = card(false)
    expect(wrapper.find('[role="region"]').exists()).toBe(false)
    expect(wrapper.find('[tabindex]').exists()).toBe(false)
  })
})
