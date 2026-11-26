import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { server } from '../../../test/mocks/server.ts'
import { button, field, option } from '../../../test/queries.ts'
import { mountApp, settle } from '../../../test/support.ts'

let cleanup: (() => void) | undefined
const requests: { method: string; url: string; body?: unknown }[] = []

beforeEach(() => {
  requests.length = 0
  server.events.on('request:start', async ({ request }) => {
    const body = ['PUT', 'POST'].includes(request.method)
      ? await request.clone().json()
      : undefined
    requests.push({
      method: request.method,
      url: new URL(request.url).pathname,
      body,
    })
  })
})

afterEach(() => {
  cleanup?.()
  cleanup = undefined
  server.events.removeAllListeners()
})

async function open(path: string) {
  const mounted = await mountApp(path)
  cleanup = mounted.cleanup
  await settle(8)
  return mounted
}

describe('the catalog lists', () => {
  it('page by page number and ask for the next page on request', async () => {
    const asked: string[] = []
    server.use(
      http.get('*/v1/datasets', ({ request }) => {
        const params = new URL(request.url).searchParams
        asked.push(`${params.get('pagenumber')}/${params.get('pagesize')}`)
        const pagenumber = Number(params.get('pagenumber'))
        const id = pagenumber === 1 ? 'first-dataset' : 'second-dataset'
        return HttpResponse.json({
          items: [
            {
              id,
              detail: { en: { title: id } },
              hasLanguage: ['en'],
              categories: ['mobility'],
              tags: [],
              owners: [],
              licenses: [],
              standards: [],
              natures: [],
              closed: false,
              distributionCount: 0,
            },
          ],
          total: 2,
          totalPages: 2,
          pagenumber,
          pagesize: 1,
        })
      }),
    )
    const { wrapper } = await open('/catalog/datasets')
    expect(asked).toEqual(['1/50'])
    await button(wrapper, 'Show more').trigger('click')
    await settle(6)
    expect(asked).toEqual(['1/50', '2/50'])
    expect(wrapper.text()).toContain('second-dataset')
    expect(
      wrapper.findAll('button').some((item) => item.text() === 'Show more'),
    ).toBe(false)
  })
})

describe('the catalog lists in the address', () => {
  function datasetsAsked(asked: (string | null)[]) {
    server.use(
      http.get('*/v1/datasets', ({ request }) => {
        asked.push(new URL(request.url).searchParams.get('q'))
        return HttpResponse.json({
          items: [],
          total: 0,
          totalPages: 0,
          pagenumber: 1,
          pagesize: 50,
        })
      }),
    )
  }

  it('searches the datasets by the text of the link, and writes a submitted search', async () => {
    const asked: (string | null)[] = []
    datasetsAsked(asked)
    const { wrapper, router } = await open('/catalog/datasets?q=bike')
    expect(asked).toEqual(['bike'])
    expect(wrapper.find('input[type="text"]').element).toHaveProperty(
      'value',
      'bike',
    )
    await wrapper.find('input[type="text"]').setValue('park')
    await wrapper.find('form[role="search"]').trigger('submit')
    await settle(6)
    expect(router.currentRoute.value.query).toEqual({ q: 'park' })
    expect(asked.at(-1)).toBe('park')
    router.go(-1)
    await settle(6)
    expect(router.currentRoute.value.query).toEqual({ q: 'bike' })
    expect(wrapper.find('input[type="text"]').element).toHaveProperty(
      'value',
      'bike',
    )
  })

  it('filters the distributions by the dataset of the link', async () => {
    const { wrapper, router } = await open(
      '/catalog/distributions?dataset=bike-sharing',
    )
    const input = wrapper.find('input.font-mono')
    expect(input.element).toHaveProperty('value', 'bike-sharing')
    expect(
      wrapper
        .find('a[href="/catalog/distributions/new?dataset=bike-sharing"]')
        .exists(),
    ).toBe(true)
    await input.setValue('')
    await wrapper.find('form').trigger('submit')
    await settle(6)
    expect(router.currentRoute.value.query).toEqual({})
  })
})

describe('dataset editing', () => {
  it('lists the datasets with a link to each', async () => {
    const { wrapper } = await open('/catalog/datasets')
    expect(wrapper.find('h1').text()).toContain('Datasets')
    const link = wrapper.find('a[href="/catalog/datasets/parking-stations"]')
    expect(link.text()).toBe('Parking stations')
  })

  it('saves owned fields with a PUT', async () => {
    const { wrapper } = await open('/catalog/datasets/parking-stations')
    expect(wrapper.find('h1').text()).toBe('Parking stations')
    await wrapper
      .findAll('[role="tab"]')
      .find((tab) => tab.text().startsWith('Deutsch'))!
      .trigger('mousedown')
    await settle(2)
    await field(wrapper, 'Title (Deutsch)').setValue('Parkplätze')
    await wrapper.find('form').trigger('submit')
    await settle(8)
    const put = requests.find((request) => request.method === 'PUT')!
    expect(put.url).toBe('/v1/datasets/parking-stations')
    expect(put.body).toMatchObject({
      detail: { de: { title: 'Parkplätze' } },
      hasLanguage: ['en', 'it', 'de'],
    })
    expect(put.body).not.toHaveProperty('owners')
    expect(wrapper.text()).toContain('Saved.')
  })

  it('validates before writing anything', async () => {
    const { wrapper } = await open('/catalog/datasets/new')
    await field(wrapper, 'Id').setValue('Bad Id')
    await wrapper.find('form').trigger('submit')
    await settle()
    expect(wrapper.text()).toContain('Some fields need attention')
    expect(wrapper.text()).toContain('Use a kebab-case slug')
    expect(requests.some((request) => request.method === 'PUT')).toBe(false)
  })

  it('requires at least one category before writing', async () => {
    const { wrapper } = await open('/catalog/datasets/new')
    await field(wrapper, 'Id').setValue('weather-stations')
    await field(wrapper, 'Title (English)').setValue('Weather stations')
    await wrapper.find('form').trigger('submit')
    await settle()
    expect(wrapper.text()).toContain('Choose at least one category.')
    expect(requests.some((request) => request.method === 'PUT')).toBe(false)
  })

  it('creates a dataset and opens it for editing', async () => {
    const { wrapper, router } = await open('/catalog/datasets/new')
    await field(wrapper, 'Id').setValue('weather-stations')
    await field(wrapper, 'Title (English)').setValue('Weather stations')
    await option(wrapper, 'Categories', 'Environment').setValue(true)
    await option(wrapper, 'Categories', 'Tourism').setValue(true)
    await wrapper.find('form').trigger('submit')
    await settle(10)
    const put = requests.find((request) => request.method === 'PUT')!
    expect(put.body).toMatchObject({ categories: ['environment', 'tourism'] })
    expect(router.currentRoute.value.path).toBe(
      '/catalog/datasets/weather-stations',
    )
  })
})

describe('the dataset page', () => {
  it('links the public page of the dataset to discovery', async () => {
    const { wrapper } = await open('/catalog/datasets/parking-stations')
    expect(
      wrapper
        .find('a[href^="https://discovery.example/datasets/"]')
        .attributes('href'),
    ).toBe('https://discovery.example/datasets/parking-stations')
  })

  it('shows the plain format label of a distribution, without version or entity', async () => {
    const { wrapper } = await open('/catalog/datasets/parking-stations')
    const section = wrapper.find('#distributions')
    expect(section.text()).toContain('Open Data Hub timeseries')
    expect(section.text()).not.toContain('Open Data Hub timeseries ·')
  })
})

describe('distribution editing', () => {
  it('edits the providers list and saves it in order without derived fields', async () => {
    const { wrapper } = await open(
      '/catalog/distributions/parking-stations.inventory',
    )
    const rows = () => wrapper.findAll('#providers tbody tr')
    expect(rows()).toHaveLength(3)
    expect(
      wrapper
        .find('[aria-label="Move Autostrada del Brennero up"]')
        .attributes(),
    ).toHaveProperty('disabled')
    const closed = wrapper
      .findAll('label')
      .find((item) => item.text() === 'Closed data of provider 1')!
    await closed.find('input').setValue(true)
    await wrapper
      .find('[aria-label="Move Municipality of Merano up"]')
      .trigger('click')
    await button(wrapper, 'Add provider').trigger('click')
    expect(rows()).toHaveLength(4)
    await wrapper.find('form').trigger('submit')
    await settle()
    expect(requests.some((request) => request.method === 'PUT')).toBe(false)
    expect(rows()[3]!.text()).toContain('Required.')
    await wrapper.find('[aria-label="Remove provider 4"]').trigger('click')
    await wrapper.find('form').trigger('submit')
    await settle(8)
    const put = requests.find((request) => request.method === 'PUT')!
    expect(put.url).toBe('/v1/distributions/parking-stations.inventory')
    const body = put.body as { providers: { name: string; closed: boolean }[] }
    expect(body.providers.map((provider) => provider.name)).toEqual([
      'Autostrada del Brennero',
      'Municipality of Merano',
      'Municipality of Bolzano',
    ])
    expect(body.providers[0]).toMatchObject({
      closed: true,
      technicalProvider: 'NOI Techpark',
      license: 'CC0-1.0',
    })
    expect(put.body).not.toHaveProperty('enhancement')
    expect(put.body).not.toHaveProperty('health')
  })

  it('rejects a malformed access request before saving', async () => {
    const { wrapper } = await open('/catalog/distributions/museums.pois')
    await field(wrapper, 'Request access of provider 1').setValue(
      'www.example.com',
    )
    await wrapper.find('form').trigger('submit')
    await settle()
    expect(wrapper.text()).toContain('Enter an https URL or a mailto: address.')
    expect(requests.some((entry) => entry.method === 'PUT')).toBe(false)
  })

  it('prefills a new distribution with its dataset', async () => {
    const { wrapper } = await open(
      '/catalog/distributions/new?dataset=bike-sharing',
    )
    expect((field(wrapper, 'Dataset').element as HTMLInputElement).value).toBe(
      'bike-sharing',
    )
    expect((field(wrapper, 'Id').element as HTMLInputElement).value).toBe(
      'bike-sharing.',
    )
  })

  it('links the public page of a distribution to discovery', async () => {
    const { wrapper } = await open(
      '/catalog/distributions/parking-stations.inventory',
    )
    expect(
      wrapper
        .find('a[href^="https://discovery.example/distributions/"]')
        .attributes('href'),
    ).toBe('https://discovery.example/distributions/parking-stations.inventory')
  })
})

describe('data services and tools', () => {
  async function confirmDelete(
    wrapper: Awaited<ReturnType<typeof open>>['wrapper'],
  ) {
    await button(wrapper, 'Delete…').trigger('click')
    await settle(2)
    const confirm = Array.from(
      document.body.querySelectorAll<HTMLButtonElement>(
        '[role="dialog"] button',
      ),
    ).find((item) => item.textContent?.trim() === 'Delete')!
    confirm.click()
    await settle(8)
  }

  it('refuses to delete a data service still in use', async () => {
    const { wrapper } = await open(
      '/catalog/data-services/opendatahub-timeseries-api',
    )
    await confirmDelete(wrapper)
    expect(document.body.textContent).toContain(
      'is served by opendatahub-timeseries-api',
    )
  })

  it('deletes a tool and returns to the list', async () => {
    const { wrapper, router } = await open('/catalog/tools/gtfs-viewer')
    expect(wrapper.text()).toContain('Example:')
    await confirmDelete(wrapper)
    expect(requests.some((request) => request.method === 'DELETE')).toBe(true)
    await vi.waitFor(() =>
      expect(router.currentRoute.value.path).toBe('/catalog/tools'),
    )
    expect(wrapper.text()).not.toContain('Inspect the GTFS feed')
  })

  it('shows an error for a failing save and keeps the draft', async () => {
    server.use(
      http.put('*/v1/tools/:id', () =>
        HttpResponse.json(
          { title: 'Conflict', status: 409, detail: 'tool is locked' },
          { status: 409 },
        ),
      ),
    )
    const { wrapper } = await open('/catalog/tools/gtfs-viewer')
    await wrapper.find('form').trigger('submit')
    await settle(6)
    expect(wrapper.text()).toContain('tool is locked')
  })
})
