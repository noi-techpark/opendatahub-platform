import { delay, http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { server } from '../../../test/mocks/server.ts'
import {
  button,
  field,
  option,
  pagerButton,
  pagerSummary,
} from '../../../test/queries.ts'
import { enterText } from '@opendatahub/catalog-ui/testing/search-select'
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

function collectionsPaged(asked: string[], totalPages = 2) {
  server.use(
    http.get('*/v1/collections', ({ request }) => {
      const params = new URL(request.url).searchParams
      asked.push(`${params.get('pagenumber')}/${params.get('pagesize')}`)
      const pagenumber = Number(params.get('pagenumber'))
      const id = pagenumber === 1 ? 'first-collection' : 'second-collection'
      return HttpResponse.json({
        items:
          pagenumber > totalPages
            ? []
            : [{ ...collectionItem, id, detail: { en: { title: id } } }],
        total: 80,
        totalPages,
        pagenumber,
        pagesize: Number(params.get('pagesize')),
      })
    }),
  )
}

const collectionItem = {
  hasLanguage: ['en'],
  categories: ['mobility'],
  tags: [],
  owners: [],
  licenses: [],
  standards: [],
  natures: [],
  closed: false,
  datasetCount: 0,
}

describe('the catalog lists', () => {
  it('pages the collections with a pager above and below that stay in step', async () => {
    const asked: string[] = []
    collectionsPaged(asked)
    const { wrapper, router } = await open('/catalog/collections')
    expect(asked).toEqual(['1/50'])
    expect(pagerSummary(wrapper, 'above')).toBe('1–50 of 80')
    expect(pagerSummary(wrapper, 'below')).toBe('1–50 of 80')
    expect(
      pagerButton(wrapper, 'Previous page').attributes('disabled'),
    ).toBeDefined()

    await pagerButton(wrapper, 'Next page').trigger('click')
    await settle(6)
    expect(asked).toEqual(['1/50', '2/50'])
    expect(router.currentRoute.value.query).toEqual({ page: '2' })
    expect(wrapper.text()).toContain('second-collection')
    expect(wrapper.text()).not.toContain('first-collection')
    expect(pagerSummary(wrapper, 'above')).toBe('51–80 of 80')
    expect(
      pagerButton(wrapper, 'Page 2', 'above').attributes('aria-current'),
    ).toBe('page')
    expect(
      pagerButton(wrapper, 'Next page', 'above').attributes('disabled'),
    ).toBeDefined()

    router.go(-1)
    await settle(6)
    expect(router.currentRoute.value.query).toEqual({})
    expect(wrapper.text()).toContain('first-collection')
  })

  it('opens the page and page size of the link', async () => {
    const asked: string[] = []
    collectionsPaged(asked)
    await open('/catalog/collections?page=2&pagesize=20')
    expect(asked).toEqual(['2/20'])
  })

  it('goes back to page one when the search changes', async () => {
    const asked: string[] = []
    collectionsPaged(asked)
    const { wrapper, router } = await open('/catalog/collections?q=bike&page=2')
    await wrapper.find('input[type="text"]').setValue('park')
    await wrapper.find('form[role="search"]').trigger('submit')
    await settle(6)
    expect(router.currentRoute.value.query).toEqual({ q: 'park' })
    expect(asked.at(-1)).toBe('1/50')
  })

  it('shows the last page for a page past it and leaves the address as it is', async () => {
    const asked: string[] = []
    collectionsPaged(asked)
    const { wrapper, router } = await open('/catalog/collections?page=9')
    await settle(6)
    expect(asked).toEqual(['9/50', '2/50'])
    expect(router.currentRoute.value.query).toEqual({ page: '9' })
    expect(wrapper.text()).toContain('second-collection')
    expect(pagerSummary(wrapper, 'above')).toBe('51–80 of 80')
    await pagerButton(wrapper, 'Previous page').trigger('click')
    await settle(6)
    expect(router.currentRoute.value.query).toEqual({})
    expect(wrapper.text()).toContain('first-collection')
  })

  it('shows no empty list for a page past the last one while the last is loading', async () => {
    server.use(
      http.get('*/v1/collections', async ({ request }) => {
        const params = new URL(request.url).searchParams
        const page = Number(params.get('pagenumber'))
        if (page === 2) await delay(1500)
        return HttpResponse.json({
          items:
            page > 2
              ? []
              : [
                  {
                    ...collectionItem,
                    id: 'x',
                    detail: { en: { title: 'x' } },
                  },
                ],
          total: 80,
          totalPages: 2,
          pagenumber: page,
          pagesize: 50,
        })
      }),
    )
    const { wrapper } = await open('/catalog/collections?page=9')
    await new Promise((resolve) => setTimeout(resolve, 600))
    expect(wrapper.text()).not.toContain('No collection matches.')
    expect(wrapper.text()).toContain('Loading')
  })

  it('reads a page size that is not offered as the default', async () => {
    const asked: string[] = []
    collectionsPaged(asked)
    await open('/catalog/collections?pagesize=7')
    expect(asked).toEqual(['1/50'])
  })
})

describe('the catalog lists in the address', () => {
  function collectionsAsked(asked: (string | null)[]) {
    server.use(
      http.get('*/v1/collections', ({ request }) => {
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

  it('searches the collections by the text of the link, and writes a submitted search', async () => {
    const asked: (string | null)[] = []
    collectionsAsked(asked)
    const { wrapper, router } = await open('/catalog/collections?q=bike')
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

  it('filters the datasets by the collection of the link', async () => {
    const { wrapper, router } = await open(
      '/catalog/datasets?collection=bike-sharing',
    )
    const input = wrapper.find('input.font-mono')
    expect(input.element).toHaveProperty('value', 'bike-sharing')
    expect(
      wrapper
        .find('a[href="/catalog/datasets/new?collection=bike-sharing"]')
        .exists(),
    ).toBe(true)
    await input.setValue('')
    await wrapper.find('form').trigger('submit')
    await settle(6)
    expect(router.currentRoute.value.query).toEqual({})
  })
})

describe('collection editing', () => {
  it('lists the collections with a link to each', async () => {
    const { wrapper } = await open('/catalog/collections')
    expect(wrapper.find('h1').text()).toContain('Collections')
    const link = wrapper.find('a[href="/catalog/collections/parking-stations"]')
    expect(link.text()).toBe('Parking stations')
  })

  it('saves owned fields with a PUT', async () => {
    const { wrapper } = await open('/catalog/collections/parking-stations')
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
    expect(put.url).toBe('/v1/collections/parking-stations')
    expect(put.body).toMatchObject({
      detail: { de: { title: 'Parkplätze' } },
      hasLanguage: ['en', 'it', 'de'],
    })
    expect(put.body).not.toHaveProperty('owners')
    expect(wrapper.text()).toContain('Saved.')
  })

  it('validates before writing anything', async () => {
    const { wrapper } = await open('/catalog/collections/new')
    await field(wrapper, 'Id').setValue('Bad Id')
    await wrapper.find('form').trigger('submit')
    await settle()
    expect(wrapper.text()).toContain('Some fields need attention')
    expect(wrapper.text()).toContain('Use a kebab-case slug')
    expect(requests.some((request) => request.method === 'PUT')).toBe(false)
  })

  it('requires at least one category before writing', async () => {
    const { wrapper } = await open('/catalog/collections/new')
    await field(wrapper, 'Id').setValue('weather-stations')
    await field(wrapper, 'Title (English)').setValue('Weather stations')
    await wrapper.find('form').trigger('submit')
    await settle()
    expect(wrapper.text()).toContain('Choose at least one category.')
    expect(requests.some((request) => request.method === 'PUT')).toBe(false)
  })

  it('creates a collection and opens it for editing', async () => {
    const { wrapper, router } = await open('/catalog/collections/new')
    await field(wrapper, 'Id').setValue('weather-stations')
    await field(wrapper, 'Title (English)').setValue('Weather stations')
    await option(wrapper, 'Categories', 'Environment').setValue(true)
    await option(wrapper, 'Categories', 'Tourism').setValue(true)
    await wrapper.find('form').trigger('submit')
    await settle(10)
    const put = requests.find((request) => request.method === 'PUT')!
    expect(put.body).toMatchObject({ categories: ['environment', 'tourism'] })
    expect(router.currentRoute.value.path).toBe(
      '/catalog/collections/weather-stations',
    )
  })
})

describe('the collection page', () => {
  it('links the public page of the collection to discovery', async () => {
    const { wrapper } = await open('/catalog/collections/parking-stations')
    expect(
      wrapper
        .find('a[href^="https://discovery.example/collections/"]')
        .attributes('href'),
    ).toBe('https://discovery.example/collections/parking-stations')
  })

  it('shows the plain format label of a dataset, without version or entity', async () => {
    const { wrapper } = await open('/catalog/collections/parking-stations')
    const section = wrapper.find('#datasets')
    expect(section.text()).toContain('Time series')
    expect(section.text()).not.toContain('Time series ·')
  })
})

describe('dataset editing', () => {
  it('edits the providers list and saves it in order without derived fields', async () => {
    const { wrapper } = await open(
      '/catalog/datasets/parking-stations.inventory',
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
      .find((item) => item.text() === 'Closed data of entry 1')!
    await closed.find('input').setValue(true)
    await wrapper
      .find('[aria-label="Move Municipality of Merano up"]')
      .trigger('click')
    await button(wrapper, 'Add provider').trigger('click')
    expect(rows()).toHaveLength(4)
    await enterText(field(wrapper, 'Provider of entry 4'), 'Some operator')
    expect(rows()[3]!.text()).toContain('Not registered: no provider page.')
    await wrapper.find('form').trigger('submit')
    await settle(8)
    const put = requests.find((request) => request.method === 'PUT')!
    expect(put.url).toBe('/v1/datasets/parking-stations.inventory')
    const body = put.body as { providers: Record<string, unknown>[] }
    expect(body.providers.map((entry) => entry.provider)).toEqual([
      { id: 'a22' },
      { id: 'municipality-of-merano' },
      { id: 'municipality-of-bolzano' },
      { name: 'Some operator' },
    ])
    expect(body.providers[0]).toMatchObject({
      closed: true,
      technicalProvider: { id: 'noi-techpark' },
      license: 'CC0-1.0',
    })
    expect(put.body).not.toHaveProperty('enhancement')
    expect(put.body).not.toHaveProperty('health')
  })

  it('links a typed registered name and saves an entry that names no provider', async () => {
    const { wrapper } = await open('/catalog/datasets/museums.pois')
    const provider = field(wrapper, 'Provider of entry 1')
    await enterText(provider, 'noi techpark')
    expect((provider.element as HTMLInputElement).value).toBe('NOI Techpark')
    await button(wrapper, 'Add provider').trigger('click')
    await field(wrapper, 'License of entry 2').setValue('CC0-1.0')
    await wrapper.find('form').trigger('submit')
    await settle(8)
    const put = requests.find((request) => request.method === 'PUT')!
    const body = put.body as { providers: Record<string, unknown>[] }
    expect(body.providers[0]!.provider).toEqual({ id: 'noi-techpark' })
    expect(body.providers[1]).toEqual({ closed: false, license: 'CC0-1.0' })
  })

  it('rejects a malformed access request before saving', async () => {
    const { wrapper } = await open('/catalog/datasets/museums.pois')
    await field(wrapper, 'Request access of entry 1').setValue(
      'www.example.com',
    )
    await wrapper.find('form').trigger('submit')
    await settle()
    expect(wrapper.text()).toContain('Enter an https URL or a mailto: address.')
    expect(requests.some((entry) => entry.method === 'PUT')).toBe(false)
  })

  it('prefills a new dataset with its collection', async () => {
    const { wrapper } = await open(
      '/catalog/datasets/new?collection=bike-sharing',
    )
    expect(
      (field(wrapper, 'Collection').element as HTMLInputElement).value,
    ).toBe('bike-sharing')
    expect((field(wrapper, 'Id').element as HTMLInputElement).value).toBe(
      'bike-sharing.',
    )
  })

  it('links the public page of a dataset to discovery', async () => {
    const { wrapper } = await open(
      '/catalog/datasets/parking-stations.inventory',
    )
    expect(
      wrapper
        .find('a[href^="https://discovery.example/datasets/"]')
        .attributes('href'),
    ).toBe('https://discovery.example/datasets/parking-stations.inventory')
  })
})

describe('providers', () => {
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

  it('lists the providers with their counts and finds them by name', async () => {
    const { wrapper, router } = await open('/catalog/providers')
    const row = wrapper
      .findAll('tbody tr')
      .find((item) => item.text().includes('Municipality of Bolzano'))!
    expect(row.find('a').attributes('href')).toBe(
      '/catalog/providers/municipality-of-bolzano',
    )
    expect(row.findAll('td').map((cell) => cell.text())).toEqual([
      'Municipality of Bolzanomunicipality-of-bolzano',
      '4',
      '2',
    ])
    await field(wrapper, 'Search by name').setValue('appa')
    await settle()
    expect(wrapper.findAll('tbody tr a').map((link) => link.text())).toEqual([
      'APPA Bolzano',
      'APPA Trento',
    ])
    await vi.waitFor(() =>
      expect(router.currentRoute.value.query.q).toBe('appa'),
    )
    await field(wrapper, 'Search by name').setValue('nobody')
    await settle()
    expect(wrapper.text()).toContain('No provider matches “nobody”.')
  })

  it('previews the profile sanitised and names what the allowlist refuses', async () => {
    const { wrapper } = await open('/catalog/providers/municipality-of-bolzano')
    const preview = () => wrapper.find('#profile [class*="max-w-measure"]')
    expect(preview().find('strong').text()).toBe('parking garages')
    await field(wrapper, 'Profile HTML').setValue(
      '<p onclick="x()">Hi</p><script>alert(1)</script>',
    )
    await settle()
    expect(preview().html()).not.toContain('script')
    expect(preview().html()).not.toContain('onclick')
    expect(wrapper.text()).toContain(
      'Not allowed, refused on save: <script>, onclick on <p>.',
    )
  })

  it('shows on the name field that another provider has the name, as the catalog refuses it', async () => {
    const { wrapper } = await open('/catalog/providers/municipality-of-bolzano')
    await field(wrapper, 'Name').setValue('noi techpark')
    expect(wrapper.text()).toContain(
      'Another registered provider, noi-techpark, has this name',
    )
    await wrapper.find('form').trigger('submit')
    await settle(8)
    expect(wrapper.text()).toContain(
      'Not saved: provider name noi techpark is taken by noi-techpark',
    )
  })

  it('refuses a new provider with an id already registered instead of replacing it', async () => {
    const { wrapper } = await open('/catalog/providers/new')
    await field(wrapper, 'Id').setValue('noi-techpark')
    await field(wrapper, 'Name').setValue('Another NOI')
    await wrapper.find('form').trigger('submit')
    await settle(8)
    expect(requests.some((request) => request.method === 'PUT')).toBe(false)
    expect(wrapper.text()).toContain(
      'A provider with this id is already registered',
    )
  })

  it('saves the owned fields with a PUT and shows a refusal of the catalog', async () => {
    const { wrapper } = await open('/catalog/providers/municipality-of-bolzano')
    await field(wrapper, 'Description (Italiano)').setValue('')
    await field(wrapper, 'Website').setValue('https://bolzano.example')
    await wrapper.find('form').trigger('submit')
    await settle(8)
    const put = requests.find((request) => request.method === 'PUT')!
    expect(put.url).toBe('/v1/providers/municipality-of-bolzano')
    expect(put.body).toMatchObject({
      name: 'Municipality of Bolzano',
      website: 'https://bolzano.example',
    })
    expect(put.body).not.toHaveProperty('datasetCount')
    expect(
      (put.body as { description: Record<string, string> }).description,
    ).not.toHaveProperty('it')

    await field(wrapper, 'Profile HTML').setValue('<div>x</div>')
    await wrapper.find('form').trigger('submit')
    await settle(8)
    expect(wrapper.text()).toContain('profile: tag <div> is not allowed')
  })

  it('checks a new provider before writing and opens it once created', async () => {
    const { wrapper, router } = await open('/catalog/providers/new')
    await field(wrapper, 'Id').setValue('Some Operator')
    await wrapper.find('form').trigger('submit')
    await settle()
    expect(requests.some((request) => request.method === 'PUT')).toBe(false)
    expect(wrapper.text()).toContain('municipality-of-bolzano')
    await field(wrapper, 'Id').setValue('some-operator')
    await field(wrapper, 'Name').setValue('Some operator')
    await wrapper.find('form').trigger('submit')
    await settle(8)
    await vi.waitFor(() =>
      expect(router.currentRoute.value.path).toBe(
        '/catalog/providers/some-operator',
      ),
    )
  })

  it('does not offer to delete a provider datasets still name', async () => {
    const { wrapper } = await open('/catalog/providers/municipality-of-bolzano')
    expect(wrapper.text()).toContain(
      'Named by 4 datasets. Write them without this provider before deleting it.',
    )
    expect(button(wrapper, 'Delete…').attributes()).toHaveProperty('disabled')
  })

  it('shows the conflict the catalog answers a delete with', async () => {
    server.use(
      http.get('*/v1/providers/:id', () =>
        HttpResponse.json({
          id: 'skyalps',
          name: 'SkyAlps',
          datasetCount: 0,
          collectionCount: 0,
        }),
      ),
    )
    const { wrapper } = await open('/catalog/providers/skyalps')
    await confirmDelete(wrapper)
    expect(document.body.textContent).toContain(
      'provider skyalps is still named by datasets',
    )
  })

  it('deletes an unused provider and returns to the list', async () => {
    const { wrapper, router } = await open('/catalog/providers/new')
    await field(wrapper, 'Id').setValue('unused')
    await field(wrapper, 'Name').setValue('Unused')
    await wrapper.find('form').trigger('submit')
    await settle(8)
    await vi.waitFor(() =>
      expect(router.currentRoute.value.path).toBe('/catalog/providers/unused'),
    )
    await settle(8)
    await confirmDelete(wrapper)
    expect(requests.some((request) => request.method === 'DELETE')).toBe(true)
    await vi.waitFor(() =>
      expect(router.currentRoute.value.path).toBe('/catalog/providers'),
    )
  })

  it('says when no provider has the id', async () => {
    const { wrapper } = await open('/catalog/providers/nobody')
    expect(wrapper.text()).toContain('Provider not found')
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

  describe('the access fields of a data service', () => {
    const path = '/catalog/data-services/opendatahub-timeseries-api'
    const put = () => requests.find((request) => request.method === 'PUT')

    it('shows what the catalog stores', async () => {
      const { wrapper } = await open(path)
      expect(
        (field(wrapper, 'Documentation URL').element as HTMLInputElement).value,
      ).toBe('https://docs.opendatahub.com/use-data/time-series-api/reference/')
      expect(
        (field(wrapper, 'Largest page size').element as HTMLInputElement).value,
      ).toBe('200')
      expect(
        (field(wrapper, 'Authentication').element as HTMLSelectElement).value,
      ).toBe('optional')
    })

    it('writes them back as they were, so saving the form resets nothing', async () => {
      const { wrapper } = await open(path)
      await field(wrapper, 'Endpoint description').setValue(
        'https://api.example/apispec',
      )
      await wrapper.find('form').trigger('submit')
      await settle(8)
      expect(put()!.body).toMatchObject({
        authentication: 'optional',
        documentation:
          'https://docs.opendatahub.com/use-data/time-series-api/reference/',
        maxPageSize: 200,
      })
    })

    it('saves a changed documentation and page size, and drops an emptied one', async () => {
      const { wrapper } = await open(path)
      await field(wrapper, 'Documentation URL').setValue(
        'https://docs.example/api',
      )
      await field(wrapper, 'Largest page size').setValue('50')
      await wrapper.find('form').trigger('submit')
      await settle(8)
      expect(put()!.body).toMatchObject({
        documentation: 'https://docs.example/api',
        maxPageSize: 50,
      })

      requests.length = 0
      await field(wrapper, 'Documentation URL').setValue('')
      await field(wrapper, 'Largest page size').setValue('')
      await wrapper.find('form').trigger('submit')
      await settle(8)
      expect(put()!.body).not.toHaveProperty('documentation')
      expect(put()!.body).not.toHaveProperty('maxPageSize')
      expect(put()!.body).toMatchObject({ authentication: 'optional' })
    })

    it('refuses a page size that is not a whole number of at least 1, and a documentation that is not a web address', async () => {
      const { wrapper } = await open(path)
      await field(wrapper, 'Largest page size').setValue('0')
      await field(wrapper, 'Documentation URL').setValue('docs')
      await wrapper.find('form').trigger('submit')
      await settle(4)
      expect(put()).toBeUndefined()
      expect(wrapper.text()).toContain('Enter a whole number of at least 1.')
      expect(wrapper.text()).toContain('Enter an http or https URL.')
    })

    it('changes the authentication from the select', async () => {
      const { wrapper } = await open(path)
      await field(wrapper, 'Authentication').setValue('none')
      await wrapper.find('form').trigger('submit')
      await settle(8)
      expect(put()!.body).toMatchObject({ authentication: 'none' })
    })

    it('starts a new data service without a token', async () => {
      const { wrapper } = await open('/catalog/data-services/new')
      expect(wrapper.text()).toContain('None: the API takes no token')
    })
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
