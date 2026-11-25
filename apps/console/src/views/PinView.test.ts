import { encodePayload } from '@opendatahub/pin'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeIam, mountPage, catalogAccess } from '../../test/support.ts'
import type { WebcomponentManifest } from '../dashboard/types.ts'
import PinView from './PinView.vue'

vi.mock('../dashboard/loader.ts', () => ({
  loadWidget: () => new Promise<void>(() => undefined),
}))

// The map needs a role in this file, to see what the page says to a person without it.
const gatedMap = vi.hoisted(() => ({
  role: 'opendatahub-catalog:catalog-editor',
}))
vi.mock('../dashboard/manifests.ts', async (original) => {
  const real = await original<typeof import('../dashboard/manifests.ts')>()
  return {
    ...real,
    manifestById: (id: string) => {
      const manifest = real.manifestById(id)
      return id === 'odh-map-view' && manifest
        ? ({ ...manifest, requiredRole: gatedMap.role } as WebcomponentManifest)
        : manifest
    },
  }
})

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ items: [], data: [] })),
  )
})

const map = `/pin?${new URLSearchParams({
  v: '1',
  tool: 'catalog',
  kind: 'map',
  payload: encodePayload({ title: 'Parking', layers: ['a'] }),
})}`

async function page(
  location: string,
  signedIn: boolean,
  access = [catalogAccess],
) {
  const wrapper = await mountPage(PinView, {
    signedIn,
    access,
    location,
    iam: fakeIam(),
  })
  await flushPromises()
  await flushPromises()
  return wrapper
}

describe('PinView', () => {
  it('tells a signed-out person what is pinned before asking them to sign in', async () => {
    const wrapper = await page(map, false)
    expect(wrapper.text()).toContain('Sign in to pin to your dashboard')
    expect(wrapper.get('[data-testid="pin-signed-out"]').text()).toContain(
      'Parking',
    )
    expect(wrapper.find('button[disabled]').exists()).toBe(false)
  })

  it('refuses to preview a pin that needs a role the person lacks, and offers to ask', async () => {
    const wrapper = await page(map, true, [])
    expect(wrapper.text()).toContain('You do not have access to this')
    expect(wrapper.text()).toContain(
      'needs the role opendatahub-catalog:catalog-editor',
    )
    expect(wrapper.find('odh-map-view').exists()).toBe(false)
    expect(
      wrapper.findAll('a').some((link) => link.text() === 'Request access'),
    ).toBe(true)
    expect(
      wrapper.findAll('button').some((b) => b.text() === 'Pin to dashboard'),
    ).toBe(false)
  })

  it('shows what is pinned, and pins on a confirmation only', async () => {
    const iam = fakeIam()
    const wrapper = await mountPage(PinView, {
      signedIn: true,
      access: [catalogAccess],
      location: map,
      iam,
    })
    await flushPromises()
    await flushPromises()
    expect(iam.putData).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Pin to your dashboard')
    const confirm = wrapper
      .findAll('button')
      .find((b) => b.text() === 'Pin to dashboard')!
    await confirm.trigger('click')
    await flushPromises()
    expect(iam.putData).toHaveBeenCalledOnce()
    const written = vi.mocked(iam.putData).mock.calls[0]![1] as {
      widgets: { type: string; pinned?: unknown }[]
    }
    expect(written.widgets.at(-1)).toMatchObject({
      type: 'odh-map-view',
      pinned: { tool: 'catalog', kind: 'map' },
    })
  })
})
