import { tourTarget, type TourStep } from 'opendatahub-vue-design'
import { whenTourStepsPresent } from 'opendatahub-vue-design/tour-testing'
import {
  stubScreenWidth,
  whatsNewCrossingProblems,
} from '@opendatahub/ui-shell/testing'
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
    enhancement: {
      facts: [],
      recordCount: 12,
      preview: tiles,
      bbox: [10.4, 46.2, 12.5, 47.1],
    },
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

async function openAt(path: string) {
  const { plugins, router } = appPlugins(catalog)
  await router.push(path)
  const wrapper = mount(RouterView, {
    global: { plugins },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, router }
}

const stepsWithTargets = steps.filter(
  (step) => step.target !== undefined && step.id !== 'home-format-apply',
)

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe("discovery's What's new steps", () => {
  it.each(stepsWithTargets.map((step) => [step.id, step] as const))(
    '%s points at its own target on its page on a desktop',
    async (id, step) => {
      stubScreenWidth(1280)
      const { wrapper } = await openAt(String(step.url))
      const [found] = await whenTourStepsPresent(whatsNew, [id])
      expect(found!.target).toBeDefined()
      wrapper.unmount()
    },
  )

  it.each(
    stepsWithTargets
      .filter((step) => step.opener !== undefined)
      .map((step) => [step.id, step] as const),
  )('%s points at its opener on a phone', async (id, step) => {
    stubScreenWidth(390)
    const { wrapper } = await openAt(String(step.url))
    const [found] = await whenTourStepsPresent(whatsNew, [id])
    expect(found).toMatchObject({ target: undefined })
    expect(found!.opener).toBeDefined()
    wrapper.unmount()
  })

  it('points at "Show results" inside the open filter drawer on a phone', async () => {
    stubScreenWidth(390)
    const { wrapper } = await openAt('/?standard=gtfs')
    document.querySelector<HTMLElement>(tourTarget('filters-open'))!.click()
    const [format, apply] = await whenTourStepsPresent(whatsNew, [
      'home-format',
      'home-format-apply',
    ])
    expect(apply!.target?.closest(tourTarget('filters-drawer'))).not.toBeNull()
    expect(format!.target?.closest(tourTarget('filters-drawer'))).not.toBeNull()
    wrapper.unmount()
  })

  it.each([
    [1280, 'ARTICLE', 'TR'],
    [390, 'ARTICLE', 'LI'],
  ])(
    'highlights the whole collection card and dataset row at %i px, not their title link',
    async (width, card, row) => {
      stubScreenWidth(width)
      const home = await openAt('/?standard=gtfs&q=public+transport')
      const [collection] = await whenTourStepsPresent(whatsNew, [
        'home-collection',
      ])
      expect(collection!.target?.tagName).toBe(card)
      home.wrapper.unmount()
      const page = await openAt('/collections/sta-public-transport')
      const [dataset] = await whenTourStepsPresent(whatsNew, [
        'sta-gtfs-dataset',
      ])
      expect(dataset!.target?.tagName).toBe(row)
      expect(
        dataset!.target?.querySelector(
          tourTarget('dataset-link-sta-public-transport.gtfs-static'),
        ),
      ).not.toBeNull()
      page.wrapper.unmount()
    },
  )

  it('meets the other app at the crossings both declare', () => {
    expect(whatsNewCrossingProblems(whatsNew, 'discovery')).toEqual([])
  })

  it('walks from the format filter and the search through the STA timetables to the console, and on to the Databrowser', () => {
    expect(steps.map((step) => [step.id, step.part])).toEqual([
      ['intro', 1],
      ['home-format', 1],
      ['home-format-apply', 1],
      ['search-transport', 1],
      ['home-collection', 2],
      ['explore-collection-overview', 2],
      ['sta-map-tab', 3],
      ['explore-collection-map', 3],
      ['sta-overview-tab', 3],
      ['sta-gtfs-dataset', 3],
      ['dataset-endpoints', 4],
      ['dataset-providers', 4],
      ['dataset-about', 4],
      ['dataset-coverage', 4],
      ['dataset-tab-get-data', 5],
      ['get-data-token', 5],
      ['gtfs-open-databrowser', 8],
    ])
  })

  it('moves on from the format step once GTFS is ticked', () => {
    const format = steps.find((step) => step.id === 'home-format')!
    const advance = vi.fn()
    const urlListeners: (() => void)[] = []
    const controller = new AbortController()
    let current = new URL('https://discovery.example/')
    for (const detector of [format.advanceOn!].flat()) {
      detector.watch({
        target: () => undefined,
        url: () => current,
        onUrl: (listener) => urlListeners.push(listener),
        onDom: () => {},
        signal: controller.signal,
        advance,
      })
    }
    const visit = (href: string) => {
      current = new URL(href)
      urlListeners.forEach((listener) => listener())
    }
    visit('https://discovery.example/?standard=netex')
    expect(advance).not.toHaveBeenCalled()
    visit('https://discovery.example/?standard=netex&standard=gtfs')
    expect(advance).toHaveBeenCalledOnce()
    controller.abort()
  })

  it('moves on from the search step once "public transport" is typed, the person paused and the result is there', () => {
    vi.useFakeTimers()
    const search = steps.find((step) => step.id === 'search-transport')!
    const advance = vi.fn()
    const domListeners: (() => void)[] = []
    const controller = new AbortController()
    document.body.innerHTML =
      '<form data-tour="search-bar"><input type="search" /></form><div id="results"></div>'
    for (const detector of [search.advanceOn!].flat()) {
      detector.watch({
        target: () => undefined,
        url: () => new URL('https://discovery.example/?standard=gtfs'),
        onUrl: () => {},
        onDom: (listener) => domListeners.push(listener),
        signal: controller.signal,
        advance,
      })
    }
    const input = document.querySelector('input')!
    const type = (value: string) => {
      input.value = value
      input.dispatchEvent(
        new InputEvent('input', {
          bubbles: true,
          inputType: 'insertText',
          data: value.slice(-1),
        }),
      )
    }
    type('public')
    vi.advanceTimersByTime(1000)
    expect(advance).not.toHaveBeenCalled()
    type('public transport')
    vi.advanceTimersByTime(1000)
    expect(advance).not.toHaveBeenCalled()
    document.querySelector('#results')!.innerHTML =
      '<article data-tour="collection-card-sta-public-transport"></article>'
    domListeners.forEach((listener) => listener())
    expect(advance).toHaveBeenCalledOnce()
    controller.abort()
    vi.useRealTimers()
  })

  it('hands over only where a step declares it: to the console for a token, to the Databrowser from the dataset', () => {
    const handoffs = steps
      .filter((step) => step.next !== undefined)
      .map((step) => [step.id, step.next!.app, step.next!.step])
    expect(handoffs).toEqual([
      ['get-data-token', 'console', 'token-sign-in'],
      ['gtfs-open-databrowser', 'databrowser', 'gtfs-routes-tab'],
    ])
    expect(steps.filter((step) => step.explore && step.next)).toEqual([])
  })
})
