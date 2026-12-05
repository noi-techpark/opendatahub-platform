import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { appPlugins, config, fakeIam } from '../../../test/support.ts'
import {
  carsharingId,
  descriptor,
  storeApi,
  storeCdn,
  storeWidgets,
  withOptIn,
} from '../../../test/store.ts'
import { widgetOf } from '../../dashboard/store-api.ts'
import RiskyPopover from './RiskyPopover.vue'

function mountPopover() {
  const lookup = widgetOf(descriptor(), carsharingId, 'c577cd12', {
    apiUrl: storeApi,
    origins: [storeCdn],
    requireHttps: true,
    trustedTags: new Set<string>(),
  })
  if (!lookup.ok) throw new Error('fixture')
  return mount(RiskyPopover, {
    props: { widget: lookup.widget, given: { language: 'de' } },
    attachTo: document.body,
    global: {
      plugins: appPlugins({
        signedIn: true,
        config: { ...config, storeWidgets },
        iam: fakeIam({ getData: withOptIn(true) }),
      }),
    },
  })
}

afterEach(() => document.body.replaceChildren())

describe('RiskyPopover', () => {
  it('is a button, not a title attribute, that opens what the risk is and the details', async () => {
    const wrapper = mountPopover()
    const trigger = wrapper.get('button[data-risky]')
    expect(trigger.attributes('title')).toBeUndefined()
    expect(trigger.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('[data-testid="risky-popover"]').exists()).toBe(false)
    await trigger.trigger('click')
    expect(trigger.attributes('aria-expanded')).toBe('true')
    const popover = wrapper.get('[data-testid="risky-popover"]')
    expect(popover.text()).toContain('not by Open Data Hub')
    expect(popover.text()).toContain('language')
    expect(
      popover
        .get('[data-testid="store-details"] button[aria-expanded]')
        .attributes('aria-expanded'),
    ).toBe('false')
  })

  it('closes on Escape and gives the focus back to the tag', async () => {
    const wrapper = mountPopover()
    await wrapper.get('button[data-risky]').trigger('click')
    await wrapper.get('[data-testid="risky-popover"]').trigger('keydown', {
      key: 'Escape',
    })
    await flushPromises()
    expect(wrapper.find('[data-testid="risky-popover"]').exists()).toBe(false)
    expect(document.activeElement).toBe(
      wrapper.get('button[data-risky]').element,
    )
  })
})
