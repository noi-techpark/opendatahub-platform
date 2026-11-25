import { decodePayload } from '@opendatahub/pin'
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { RouterView } from 'vue-router'
import { appPlugins, fakeCatalog, ok } from '../../test/support.ts'

const dataset = {
  id: 'parking-stations',
  detail: { en: { title: 'Parking stations', description: 'Car parks.' } },
  hasLanguage: ['en'],
  categories: ['mobility'],
  tags: [],
  standards: [],
  natures: [],
  licenses: [],
  owners: [],
  closed: false,
  distributions: [],
  dataServices: [],
}

async function open(extra: object) {
  const client = fakeCatalog({
    '/v1/datasets/{id}': () => ok({ ...dataset, ...extra }),
    '/v1/tools': () => ok({ items: [] }),
  })
  const { plugins, router } = appPlugins(client)
  await router.push('/datasets/parking-stations')
  const wrapper = mount(RouterView, {
    global: { plugins },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

describe('DatasetView pin to dashboard', () => {
  it('links a dataset with a map to a console pin of that dataset as a map', async () => {
    const wrapper = await open({
      preview: { tiles: 'x', layers: ['points'], minzoom: 0, maxzoom: 14 },
    })
    const link = wrapper
      .findAll('a')
      .find((anchor) => anchor.text() === 'Pin map to my dashboard')
    expect(link).toBeDefined()
    const url = new URL(link!.attributes('href')!)
    expect(url.origin + url.pathname).toBe('https://console.example/pin')
    expect(url.searchParams.get('tool')).toBe('catalog')
    expect(url.searchParams.get('kind')).toBe('map')
    expect(decodePayload(url.searchParams.get('payload')!)).toEqual({
      title: 'Parking stations',
      layers: ['parking-stations'],
    })
  })

  it('offers no pin for a dataset without a map', async () => {
    const wrapper = await open({})
    expect(wrapper.text()).not.toContain('Pin map to my dashboard')
  })
})
