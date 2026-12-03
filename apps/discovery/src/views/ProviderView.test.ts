import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { RouterView } from 'vue-router'
import { ApiError } from '@opendatahub/catalog-ui'
import { appPlugins, fakeCatalog, ok } from '../../test/support.ts'

const a22 = {
  id: 'a22',
  name: 'A22',
  description: { en: 'The company that runs the Brenner motorway.' },
  profile:
    '<p>Sensors along the <strong>motorway</strong>.</p><script>alert(1)</script><p onclick="x()">Open data.</p>',
  website: 'https://www.autobrennero.it',
  email: 'opendata@autobrennero.example',
  distributionCount: 3,
  datasetCount: 2,
}

const summary = (id: string, datasetId: string, extra: object = {}) => ({
  id,
  datasetId,
  title: { en: `Title of ${id}` },
  standard: { name: 'opendatahub-timeseries' },
  mediaType: 'application/json',
  nature: 'static',
  lifecycle: 'supported',
  closed: false,
  accessURL: 'https://api.example/',
  health: 'reachable',
  providers: [
    {
      provider: { id: 'a22', name: 'A22' },
      technicalProvider: { id: 'noi-techpark', name: 'NOI Techpark' },
      license: 'CC0-1.0',
      closed: false,
    },
  ],
  ...extra,
})

const rows = [
  summary('traffic.a22', 'traffic'),
  summary('traffic.a22-latest', 'traffic', { nature: 'realtime' }),
  summary('parking.a22', 'parking'),
]

interface Query {
  provider: string[]
  pagenumber: number
  pagesize: number
}

async function open(
  path: string,
  provider: object | null = a22,
  queries: Query[] = [],
  reads: string[] = [],
) {
  const client = fakeCatalog({
    '/v1/providers/{id}': () => {
      if (!provider) throw new ApiError(404, 'provider not found')
      return ok(provider)
    },
    '/v1/distributions': (init) => {
      const query = (init as { params: { query: Query } }).params.query
      queries.push(query)
      const start = (query.pagenumber - 1) * query.pagesize
      return ok({
        items: rows.slice(start, start + query.pagesize),
        total: rows.length,
        totalPages: Math.ceil(rows.length / query.pagesize),
        pagenumber: query.pagenumber,
        pagesize: query.pagesize,
      })
    },
    '/v1/datasets': () =>
      ok({
        items: [
          { id: 'traffic', detail: { en: { title: 'Dataset traffic' } } },
        ],
        total: 1,
        totalPages: 1,
        pagenumber: 1,
        pagesize: 200,
      }),
    '/v1/datasets/{id}': (init) => {
      const id = (init as { params: { path: { id: string } } }).params.path.id
      reads.push(id)
      return ok({
        id,
        detail: { en: { title: `Dataset ${id}` } },
        distributions: [],
      })
    },
  })
  const { plugins, router } = appPlugins(client)
  await router.push(path)
  const wrapper = mount(RouterView, {
    global: { plugins },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, router, queries, reads }
}

describe('the provider page', () => {
  it('thanks the provider and tells its story from the sanitised profile', async () => {
    const { wrapper } = await open('/providers/a22')
    expect(wrapper.get('h1').text()).toBe('A22')
    const text = wrapper.text()
    expect(text).toContain('Data provider')
    expect(text).toContain('The company that runs the Brenner motorway.')
    expect(text).toContain(
      'Thank you to A22 for sharing this data through Open Data Hub.',
    )
    expect(text).toContain('About A22')
    const story = wrapper.get('#provider-story').element.parentElement!
    expect(story.querySelector('strong')?.textContent).toBe('motorway')
    expect(story.querySelector('script')).toBeNull()
    expect(story.innerHTML).not.toContain('onclick')
    expect(story.textContent).not.toContain('alert')
    wrapper.unmount()
  })

  it('has no story section when the provider wrote no profile', async () => {
    const { wrapper } = await open('/providers/a22', {
      ...a22,
      profile: undefined,
    })
    expect(wrapper.find('#provider-story').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('About A22')
    wrapper.unmount()
  })

  it('lists the website and the email in the contact panel, in the same tab', async () => {
    const { wrapper } = await open('/providers/a22')
    const panel = wrapper.get('aside')
    expect(panel.text()).toContain('Contact')
    const links = panel.findAll('a')
    expect(links.map((a) => a.attributes('href'))).toEqual([
      'https://www.autobrennero.it',
      'mailto:opendata@autobrennero.example',
    ])
    expect(links[0]!.text()).toBe('autobrennero.it')
    expect(links.every((a) => a.attributes('target') === undefined)).toBe(true)
    wrapper.unmount()
  })

  it('has no contact panel without a website or an email', async () => {
    const { wrapper } = await open('/providers/a22', {
      ...a22,
      website: undefined,
      email: undefined,
    })
    expect(wrapper.find('aside').exists()).toBe(false)
    wrapper.unmount()
  })

  it('lists its distributions with their dataset, counted, from the provider filter', async () => {
    const { wrapper, queries } = await open('/providers/a22')
    expect(wrapper.text()).toContain('Data shared by A22')
    expect(wrapper.text()).toContain('3 distributions in 2 datasets')
    expect(queries[0]).toEqual({
      provider: ['a22'],
      pagenumber: 1,
      pagesize: 10,
    })
    const head = wrapper.get('thead').text()
    expect(head).toContain('Dataset')
    expect(head).not.toContain('Provider')
    const body = wrapper.get('tbody')
    expect(body.findAll('tr')).toHaveLength(3)
    expect(body.text()).toContain('Dataset traffic')
    expect(body.text()).toContain('Dataset parking')
    expect(body.find('a[href="/distributions/traffic.a22"]').exists()).toBe(
      true,
    )
    wrapper.unmount()
  })

  it('names the owned datasets from one search and reads only a dataset it serves as technical provider', async () => {
    const { wrapper, reads } = await open('/providers/a22')
    expect(reads).toEqual(['parking'])
    wrapper.unmount()
  })

  it('takes a page beyond the last back to the last one, in the address', async () => {
    const { wrapper, router } = await open('/providers/a22?page=9')
    await flushPromises()
    expect(router.currentRoute.value.query.page).toBeUndefined()
    expect(wrapper.get('tbody').findAll('tr')).toHaveLength(3)
    wrapper.unmount()
  })

  it('reads the page and its size from the address', async () => {
    const { wrapper, queries } = await open('/providers/a22?page=2&pagesize=20')
    expect(queries[0]).toEqual({
      provider: ['a22'],
      pagenumber: 2,
      pagesize: 20,
    })
    wrapper.unmount()
  })

  it('says so in the singular for one distribution in one dataset', async () => {
    const { wrapper } = await open('/providers/a22', {
      ...a22,
      distributionCount: 1,
      datasetCount: 1,
    })
    expect(wrapper.text()).toContain('1 distribution in 1 dataset')
    wrapper.unmount()
  })

  it('has a not-found page for an id no provider has', async () => {
    const { wrapper } = await open('/providers/nobody', null)
    expect(wrapper.text()).toContain('Provider not found')
    expect(wrapper.find('a[href="/"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
