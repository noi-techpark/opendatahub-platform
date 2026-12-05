import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { appPlugins, config, fakeIam } from '../../../test/support.ts'
import {
  carsharingId,
  descriptor,
  storeApi,
  storeCdn,
  storeWidgets,
  withOptIn,
} from '../../../test/store.ts'
import type { StoreRequestState } from '../../composables/use-store-request.ts'
import { widgetOf } from '../../dashboard/store-api.ts'
import StoreConfirm from './StoreConfirm.vue'

function confirmState(
  authors: { name: string; organization?: string }[],
): StoreRequestState {
  const lookup = widgetOf(descriptor({ authors }), carsharingId, 'c577cd12', {
    apiUrl: storeApi,
    origins: [storeCdn],
    requireHttps: true,
    trustedTags: new Set<string>(),
  })
  if (!lookup.ok) throw new Error('fixture')
  return {
    name: 'confirm',
    request: { id: carsharingId, version: 'c577cd12', options: {} },
    widget: lookup.widget,
  }
}

async function open(state: StoreRequestState, ready = true) {
  const wrapper = mount(StoreConfirm, {
    props: { state, settings: storeWidgets, ready },
    attachTo: document.body,
    global: {
      plugins: appPlugins({
        signedIn: true,
        config: { ...config, storeWidgets },
        iam: fakeIam({ getData: withOptIn(true) }),
      }),
    },
  })
  await flushPromises()
  return wrapper
}

afterEach(() => document.body.replaceChildren())

const dialog = () => document.querySelector('[role="dialog"]')!
const buttons = () =>
  [...dialog().querySelectorAll('button')].map((b) => b.textContent?.trim())

describe('StoreConfirm', () => {
  it('asks one question, names the publisher and keeps the technical facts closed', async () => {
    await open(confirmState([{ name: 'Simon', organization: 'NOI S.p.A' }]))
    const text = dialog().textContent!
    expect(text).toContain('Add Carsharing to your dashboard?')
    expect(text).toContain('Simon, NOI S.p.A')
    expect(text).toContain('not by Open Data Hub')
    expect(text).toContain('Add it only if you trust')
    expect(dialog().querySelector('input[type="checkbox"]')).toBeNull()
    expect(buttons()).toContain('Trust and continue')
    expect(
      dialog()
        .querySelector('[data-testid="store-details"] button[aria-expanded]')!
        .getAttribute('aria-expanded'),
    ).toBe('false')
    expect(dialog().querySelector('[data-named="true"]')).not.toBeNull()
  })

  it('describes the dialog by what the widget can do, printed once', async () => {
    await open(confirmState([{ name: 'Simon', organization: 'NOI S.p.A' }]))
    const description = document.getElementById(
      dialog().getAttribute('aria-describedby')!,
    )!
    expect(description.textContent).toContain('made by Simon, NOI S.p.A')
    expect(description.textContent).toContain('cannot see your account')
    expect(
      dialog().textContent!.split('cannot see your account').length,
      'the consequence is not printed twice',
    ).toBe(2)
  })

  it('gets louder, and says trust anyway, when the store names no publisher', async () => {
    await open(confirmState([]))
    expect(dialog().querySelector('[data-named="false"]')).not.toBeNull()
    expect(dialog().textContent).toContain('The store does not say who made')
    expect(dialog().textContent).toContain('where this link came from')
    expect(buttons()).toContain('Trust anyway and continue')
    expect(buttons()).not.toContain('Trust and continue')
  })

  it('holds the focus on Cancel and goes on only when the person says so', async () => {
    const wrapper = await open(confirmState([{ name: 'Simon' }]))
    await vi.waitFor(() =>
      expect(document.activeElement?.textContent?.trim()).toBe('Cancel'),
    )
    ;(document.activeElement as HTMLElement).click()
    expect(wrapper.emitted('cancel')).toHaveLength(1)
    expect(wrapper.emitted('continue')).toBeUndefined()
    const go = [...dialog().querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Trust and continue',
    )!
    go.click()
    expect(wrapper.emitted('continue')).toHaveLength(1)
  })

  it('cannot go on while the dashboard cannot take the widget', async () => {
    await open(confirmState([{ name: 'Simon' }]), false)
    const go = [...dialog().querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Trust and continue',
    )!
    expect(go.disabled).toBe(true)
  })
})
