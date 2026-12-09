import type { TourStep } from 'opendatahub-vue-design'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RouterView } from 'vue-router'
import { appPlugins, fakeCatalog, ok } from '../../test/support.ts'
import { whatsNew } from './whats-new.ts'

const steps: readonly TourStep[] = whatsNew.steps

// The map itself needs WebGL; the tour only needs the page around it.
vi.mock('../components/map/map-view.ts', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    MapView: defineComponent({
      emits: ['state', 'ready', 'update:visible', 'update:selected'],
      render: () => h('div', { 'data-test': 'map' }),
    }),
  }
})

const tiles = {
  tiles: 'https://catalog.example/tiles/{z}/{x}/{y}.pbf',
  layers: ['features'],
  minzoom: 8,
  maxzoom: 18,
}

const collections: Record<string, object> = {
  accommodation: {
    title: 'Accommodation',
    category: 'tourism',
    datasets: ['accommodation.lts', 'accommodation.lts.rooms'],
  },
  'sta-public-transport': {
    title: 'STA public transport',
    category: 'mobility',
    datasets: ['sta-public-transport.gtfs-static'],
    preview: tiles,
  },
}

function collection(id: string) {
  const { title, category, datasets, preview } = collections[id] as {
    title: string
    category: string
    datasets: string[]
    preview?: object
  }
  return {
    id,
    detail: { en: { title, description: `${title}.` } },
    hasLanguage: ['en'],
    categories: [category],
    tags: [],
    standards: [],
    natures: [],
    licenses: [],
    owners: [],
    access: 'open',
    lifecycle: 'supported',
    datasetCount: datasets.length,
    modified: '2026-11-24T10:00:00Z',
    ...(preview ? { preview } : {}),
    datasets: datasets.map((dataset) => ({
      id: dataset,
      collectionId: id,
      title: { en: dataset },
      standard: { name: 'opendatahub-content' },
      mediaType: 'application/json',
      nature: 'static',
      lifecycle: 'supported',
      closed: false,
      accessURL: 'https://api.example/',
      health: 'unknown',
    })),
    dataServices: [],
  }
}

function dataset(id: string) {
  return {
    id,
    collectionId: id.split('.')[0],
    detail: { en: { title: id, description: 'Records.' } },
    hasLanguage: ['en'],
    providers: [
      {
        provider: { id: 'noi', name: 'NOI' },
        license: 'CC0-1.0',
        closed: false,
      },
    ],
    standard: { name: 'opendatahub-content' },
    mediaType: 'application/json',
    nature: 'static',
    lifecycle: 'supported',
    accessURL: 'https://api.example/v1/records',
    enhancement: { facts: [], recordCount: 12, preview: tiles },
    health: 'unknown',
  }
}

const pathId = (init: unknown) =>
  (init as { params: { path: { id: string } } }).params.path.id

const catalog = fakeCatalog({
  '/v1/collections': () =>
    ok({
      items: Object.keys(collections).map(collection),
      total: 2,
      totalPages: 1,
      pagenumber: 1,
      pagesize: 20,
    }),
  '/v1/collections/facets': () => ok({}),
  '/v1/collections/{id}': (init) => ok(collection(pathId(init))),
  '/v1/datasets/{id}': (init) => ok(dataset(pathId(init))),
  '/v1/datasets/{id}/schema': (init) =>
    ok({
      datasetId: pathId(init),
      recordCount: 12,
      fields: [
        {
          path: 'name',
          type: 'string',
          fillPercentage: 100,
          distinctCount: 12,
          topValues: [],
        },
      ],
    }),
  '/v1/datasets/{id}/parts': () => ok({ items: [], next: null }),
  '/v1/tools': () =>
    ok({
      items: [
        {
          id: 'databrowser',
          detail: { en: { title: 'Open in Databrowser' } },
          urlTemplate:
            'https://databrowser.example/catalog/datasets/{datasetId}',
          appliesTo: { standards: [], natures: [] },
        },
      ],
    }),
  '/v1/changelog': () =>
    ok({
      items: [],
      total: 0,
      totalPages: 0,
      pagenumber: 1,
      pagesize: 3,
      facets: { kind: [], severity: [] },
    }),
})

function screen(width: number) {
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: query.includes('min-width: 1024px') && width >= 1024,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
}

const selectors = (list: TourStep['target']) =>
  list === undefined ? [] : typeof list === 'string' ? [list] : [...list]

const present = (list: TourStep['target']) =>
  selectors(list).some((selector) => document.querySelector(selector))

async function settle() {
  await flushPromises()
  await new Promise((resolve) => setTimeout(resolve, 20))
  await flushPromises()
}

async function openAt(path: string) {
  const { plugins, router } = appPlugins(catalog)
  await router.push(path)
  const wrapper = mount(RouterView, {
    global: { plugins },
    attachTo: document.body,
  })
  await settle()
  return { wrapper, router }
}

const stepsWithTargets = steps.filter(
  (step) => step.target !== undefined && step.id !== 'home-category-apply',
)

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe("discovery's What's new steps", () => {
  it.each(stepsWithTargets.map((step) => [step.id, step] as const))(
    '%s points at its own target on its page on a desktop',
    async (_id, step) => {
      screen(1280)
      const { wrapper } = await openAt(String(step.url))
      const [primary] = selectors(step.target)
      expect(document.querySelector(primary!)).not.toBeNull()
      wrapper.unmount()
    },
  )

  it.each(
    stepsWithTargets
      .filter((step) => step.opener !== undefined)
      .map((step) => [step.id, step] as const),
  )('%s points at its opener on a phone', async (_id, step) => {
    screen(390)
    const { wrapper } = await openAt(String(step.url))
    expect(present(step.target)).toBe(false)
    expect(present(step.opener)).toBe(true)
    wrapper.unmount()
  })

  it('points at "Show results" inside the open filter drawer on a phone', async () => {
    screen(390)
    const { wrapper } = await openAt('/?category=tourism')
    document.querySelector<HTMLElement>('[data-tour="filters-open"]')!.click()
    await settle()
    const apply = steps.find((step) => step.id === 'home-category-apply')!
    expect(present(apply.target)).toBe(true)
    expect(
      present(
        '[data-tour="filters-drawer"] [data-tour="filter-category-tourism"]',
      ),
    ).toBe(true)
    wrapper.unmount()
  })

  it('hands over to the console and the Databrowser at the steps the spec names', () => {
    const handoffs = steps
      .filter((step) => step.next || step.previous)
      .map((step) => [step.id, step.next?.app ?? step.previous?.app])
    expect(handoffs).toEqual([
      ['get-data-token', 'console'],
      ['search-transport', 'console'],
      ['gtfs-open-databrowser', 'databrowser'],
    ])
  })
})
