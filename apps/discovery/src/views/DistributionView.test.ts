import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { appPlugins, fakeCatalog, ok } from '../../test/support.ts'
import DistributionView from './DistributionView.vue'

const base = {
  id: 'parking.inventory',
  datasetId: 'parking',
  detail: { en: { title: 'Parking inventory', description: 'Car parks.' } },
  hasLanguage: ['en'],
  providers: [{ name: 'A22', license: 'CC0-1.0', closed: false }],
  standard: { name: 'opendatahub-timeseries' },
  mediaType: 'application/json',
  nature: 'static',
  lifecycle: 'supported',
  accessURL: 'https://api.example/v2/parking',
  enhancement: { facts: [], recordCount: 12 },
  health: 'unknown',
}

const dataset = {
  id: 'parking',
  detail: { en: { title: 'Parking' } },
  categories: ['mobility'],
  tags: ['parking'],
  distributions: [],
  dataServices: [],
}

const schema = {
  distributionId: 'parking.inventory',
  recordCount: 12,
  fields: [
    {
      path: 'scode',
      type: 'string',
      fillPercentage: 100,
      distinctCount: 3,
      topValues: [],
    },
  ],
}

function problem(status: number) {
  return {
    error: { title: 'Problem', detail: 'nope' },
    response: new Response(null, { status }),
  }
}

async function open(
  path: string,
  options: { distribution?: object; schema?: () => unknown } = {},
) {
  const client = fakeCatalog({
    '/v1/distributions/{id}': () => ok({ ...base, ...options.distribution }),
    '/v1/datasets/{id}': () => ok(dataset),
    '/v1/distributions/{id}/schema': options.schema ?? (() => ok(schema)),
    '/v1/tools': () => ok({ items: [] }),
  })
  const { plugins } = appPlugins(client)
  const empty = defineComponent({ render: () => h('div') })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['', '/schema', '/live']
      .map((suffix) => ({
        path: `/distributions/:id${suffix}`,
        component: DistributionView,
        meta: { tab: suffix.slice(1) || 'overview' },
      }))
      .concat([{ path: '/:p(.*)*', component: empty, meta: { tab: '' } }]),
  })
  await router.push(path)
  const wrapper = mount(RouterView, {
    global: {
      plugins: [...plugins.filter((p) => p !== plugins.at(-1)), router],
    },
    attachTo: document.body,
  })
  await flushPromises()
  await new Promise((resolve) => setTimeout(resolve, 20))
  await flushPromises()
  return { wrapper, router }
}

const tabNames = (wrapper: ReturnType<typeof mount>) =>
  wrapper
    .findAll('nav[aria-label="Distribution sections"] a')
    .map((a) => a.text())

describe('DistributionView tabs', () => {
  it('offers the overview and the schema when the schema exists', async () => {
    const { wrapper } = await open('/distributions/parking.inventory')
    expect(tabNames(wrapper)).toEqual(['Overview', 'Schema'])
  })

  it('offers no schema tab when the API says there is none', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      schema: () => problem(404),
    })
    expect(tabNames(wrapper)).toEqual(['Overview'])
  })

  it('offers the live sample for a JSON GTFS-RT feed, and only for one', async () => {
    const feed = {
      nature: 'realtime',
      standard: { name: 'gtfs-rt', entity: 'VehiclePosition' },
    }
    const live = await open('/distributions/parking.inventory', {
      distribution: feed,
      schema: () => problem(404),
    })
    expect(tabNames(live.wrapper)).toEqual(['Overview', 'Live sample'])
    const refused = await open('/distributions/parking.inventory', {
      distribution: { ...feed, accessURL: 'javascript:alert(1)' },
      schema: () => problem(404),
    })
    expect(tabNames(refused.wrapper)).toEqual(['Overview'])
  })
})

describe('DistributionView redirect', () => {
  it('sends the schema path to the overview when there is no schema', async () => {
    const { router } = await open('/distributions/parking.inventory/schema', {
      schema: () => problem(404),
    })
    expect(router.currentRoute.value.path).toBe(
      '/distributions/parking.inventory',
    )
  })

  it('sends the live path to the overview for a distribution that has no live sample', async () => {
    const { router } = await open('/distributions/parking.inventory/live')
    expect(router.currentRoute.value.path).toBe(
      '/distributions/parking.inventory',
    )
  })

  it('stays on the schema path when the schema failed to load, and offers to try again', async () => {
    const { wrapper, router } = await open(
      '/distributions/parking.inventory/schema',
      {
        schema: () => problem(400),
      },
    )
    expect(router.currentRoute.value.path).toBe(
      '/distributions/parking.inventory/schema',
    )
    expect(tabNames(wrapper)).toEqual(['Overview', 'Schema'])
    expect(wrapper.text()).toContain('The data could not be loaded.')
    expect(
      wrapper.findAll('button').some((b) => b.text() === 'Try again'),
    ).toBe(true)
  })

  it('shows the schema where it exists', async () => {
    const { wrapper, router } = await open(
      '/distributions/parking.inventory/schema',
    )
    expect(router.currentRoute.value.path).toBe(
      '/distributions/parking.inventory/schema',
    )
    expect(wrapper.text()).toContain('scode')
    expect(wrapper.text()).toContain('Based on 12 rows.')
  })
})

describe('DistributionView links', () => {
  it('leaves out the link to data whose URL is not http or https', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      distribution: { accessURL: 'javascript:alert(1)' },
    })
    expect(wrapper.findAll('a').some((a) => a.text() === 'Open the data')).toBe(
      false,
    )
    const hrefs = wrapper.findAll('[href]').map((a) => a.attributes('href'))
    expect(hrefs.some((href) => href?.startsWith('javascript:'))).toBe(false)
  })

  it('links the data when it is http or https', async () => {
    const { wrapper } = await open('/distributions/parking.inventory')
    const link = wrapper.findAll('a').find((a) => a.text() === 'Open the data')
    expect(link?.attributes('href')).toBe('https://api.example/v2/parking')
  })
})
