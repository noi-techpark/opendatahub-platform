import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { appPlugins, config, fakeIam } from '../../../test/support.ts'
import { storeWidgets, withOptIn } from '../../../test/store.ts'
import StoreBrowseCard from './StoreBrowseCard.vue'

/** `on`: the switch is on and the person opted in; `opted-out`: only the switch is on. */
async function card(gate: 'on' | 'opted-out' | 'off') {
  const wrapper = mount(StoreBrowseCard, {
    global: {
      plugins: appPlugins({
        signedIn: true,
        config: gate === 'off' ? config : { ...config, storeWidgets },
        iam: fakeIam({ getData: withOptIn(gate === 'on') }),
      }),
    },
  })
  await flushPromises()
  return wrapper
}

describe('StoreBrowseCard', () => {
  it('opens the store in a new tab once the person runs store widgets', async () => {
    const wrapper = await card('on')
    expect(wrapper.text()).toContain('Need something else?')
    const link = wrapper.get(`a[href="${storeWidgets.storeUrl}"]`)
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toContain('noopener')
  })

  it('says why the store is off for the person and links to the Danger zone', async () => {
    const wrapper = await card('opted-out')
    expect(wrapper.find(`a[href="${storeWidgets.storeUrl}"]`).exists()).toBe(
      false,
    )
    expect(wrapper.get('a[href="/profile#danger-zone"]').text()).toBe(
      'Go to the Danger zone',
    )
  })

  it('is not there while the deployment switch is off', async () => {
    const wrapper = await card('off')
    expect(wrapper.find('[data-testid="store-browse-card"]').exists()).toBe(
      false,
    )
  })
})
