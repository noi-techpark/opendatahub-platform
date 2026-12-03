import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { RouterView } from 'vue-router'
import { appPlugins, fakeCatalog, ok } from '../../test/support.ts'

const web = {
  name: 'A22',
  closed: true,
  accessRequest: 'https://ask.example/a22',
}
const mail = {
  name: 'IDM',
  closed: true,
  accessRequest: 'mailto:ask@example.org?subject=x',
}

const summary = (id: string, providers: object[]) => ({
  id,
  datasetId: 'parking',
  title: { en: `Title of ${id}` },
  standard: { name: 'opendatahub-timeseries' },
  mediaType: 'application/json',
  nature: 'static',
  lifecycle: 'supported',
  closed: providers.some((p) => (p as { closed: boolean }).closed),
  accessURL: 'https://api.example/',
  health: 'unknown',
  providers,
})

const dataset = (distributions: object[], access = 'closed') => ({
  id: 'parking',
  detail: { en: { title: 'Parking' } },
  hasLanguage: ['en'],
  categories: ['mobility'],
  tags: [],
  standards: [],
  natures: [],
  licenses: [],
  owners: [],
  access,
  distributions,
  dataServices: [],
})

async function open(
  path: string,
  distributions: object[],
  providers: object[],
) {
  const client = fakeCatalog({
    '/v1/datasets/{id}': () => ok(dataset(distributions)),
    '/v1/distributions/{id}': () =>
      ok({
        id: 'parking.inventory',
        datasetId: 'parking',
        detail: { en: { title: 'Parking inventory' } },
        hasLanguage: ['en'],
        providers,
        standard: { name: 'opendatahub-timeseries' },
        mediaType: 'application/json',
        nature: 'static',
        lifecycle: 'supported',
        accessURL: 'https://api.example/',
        enhancement: { facts: [] },
        health: 'unknown',
      }),
    '/v1/tools': () => ok({ items: [] }),
  })
  const { plugins, router } = appPlugins(client)
  await router.push(path)
  const wrapper = mount(RouterView, {
    global: { plugins },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, router }
}

const hrefs = (wrapper: ReturnType<typeof mount>) =>
  Object.fromEntries(
    wrapper.findAll('a').map((a) => [a.text(), a.attributes('href')]),
  )

describe('the request step of a distribution', () => {
  const path = '/distributions/parking.inventory/request'

  it('says what the data is, who decides, where the request goes, what to write and what happens next', async () => {
    const { wrapper } = await open(path, [], [web])
    expect(wrapper.get('h1').text()).toBe('Request access')
    const text = wrapper.text()
    expect(text).toContain('to Parking inventory')
    expect(wrapper.get('dl').text()).toContain('Parking inventory')
    expect(wrapper.get('dl').text()).toContain('A22')
    expect(wrapper.get('dl').text()).toContain('ask.example')
    expect(text).toContain('What to write')
    expect(text).toContain('Open Data Hub account')
    expect(text).toContain('parking.inventory')
    expect(text).toContain('What happens next')
    expect(text).toContain('A22 decides who may use this data.')
  })

  it('goes on to the provider’s own request link, in the same tab, and promises no time and no prefill', async () => {
    const { wrapper } = await open(path, [], [web])
    const go = wrapper
      .findAll('a')
      .find((a) => a.text().startsWith('Continue to'))!
    expect(go.text()).toBe('Continue to ask.example')
    expect(go.attributes('href')).toBe('https://ask.example/a22')
    expect(go.attributes('target')).toBeUndefined()
    expect(go.classes()).toContain('bg-primary')
    const text = wrapper.text()
    expect(text).not.toMatch(/\d+ (days|hours)|within|You have access/i)
    expect(text).toContain('Continues on ask.example, in this tab.')
  })

  it('writes the email for a mailto request', async () => {
    const { wrapper } = await open(path, [], [mail])
    const go = wrapper
      .findAll('a')
      .find((a) => a.text().startsWith('Write the email'))!
    expect(go.text()).toBe('Write the email to ask@example.org')
    expect(go.attributes('href')).toBe('mailto:ask@example.org?subject=x')
    expect(wrapper.text()).toContain('Opens your email program.')
  })

  it('cancels back to the distribution and has a breadcrumb through the dataset', async () => {
    const { wrapper } = await open(path, [], [web])
    expect(hrefs(wrapper).Cancel).toBe('/distributions/parking.inventory')
    const crumbs = wrapper.get('nav[aria-label="Breadcrumb"]')
    expect(crumbs.findAll('a').map((a) => a.attributes('href'))).toEqual([
      '/',
      '/datasets/parking',
      '/distributions/parking.inventory',
    ])
  })

  it('says where it cannot lead when no provider says where to ask', async () => {
    const { wrapper } = await open(path, [], [{ name: 'A22', closed: true }])
    expect(wrapper.text()).toContain('has not said where to send a request')
    expect(
      wrapper.findAll('a').some((a) => a.classes().includes('bg-primary')),
    ).toBe(false)
    expect(hrefs(wrapper).Cancel).toBe('/distributions/parking.inventory')
  })

  it('says the data is open, and sends nothing, for a distribution that is open', async () => {
    const { wrapper } = await open(path, [], [{ name: 'A22', closed: false }])
    expect(wrapper.text()).toContain('This data is open')
    expect(wrapper.text()).not.toContain('What to write')
    expect(wrapper.find('a[href^="https://ask"]').exists()).toBe(false)
  })
})

describe('the request step of a dataset', () => {
  const path = '/datasets/parking/request'

  it('asks for every distribution on request at once', async () => {
    const { wrapper } = await open(
      path,
      [
        summary('parking.a', [web]),
        summary('parking.b', [web, { name: 'IDM', closed: true }]),
        summary('parking.open', [{ name: 'Open', closed: false }]),
      ],
      [],
    )
    expect(wrapper.get('dl').text()).toContain('2 distributions of Parking')
    expect(wrapper.get('dl').text()).toContain('A22 and IDM')
    expect(wrapper.text()).toContain(
      'A22 and IDM decide who may use this data.',
    )
    expect(hrefs(wrapper).Cancel).toBe('/datasets/parking')
    expect(
      wrapper
        .findAll('a')
        .find((a) => a.text().startsWith('Continue to'))!
        .attributes('href'),
    ).toBe('https://ask.example/a22')
  })
})

describe('the request step with several closed providers', () => {
  const path = '/distributions/parking.inventory/request'
  const other = {
    name: 'IDM',
    closed: true,
    accessRequest: 'https://ask.example/idm',
  }
  const third = { name: 'LTS', closed: true }

  it('has one Continue per distinct link, each naming its providers, and the first is primary', async () => {
    const { wrapper } = await open(path, [], [web, other])
    const go = wrapper
      .findAll('a')
      .filter((a) => a.text().startsWith('Continue to'))
    expect(go.map((a) => [a.text(), a.attributes('href')])).toEqual([
      ['Continue to ask.example', 'https://ask.example/a22'],
      ['Continue to ask.example', 'https://ask.example/idm'],
    ])
    expect(go[0]!.classes()).toContain('bg-primary')
    expect(go[1]!.classes()).not.toContain('bg-primary')
    expect(wrapper.text()).toContain('For A22')
    expect(wrapper.text()).toContain('For IDM')
    expect(wrapper.text()).toContain('You send a request to each place below')
  })

  it('shares one button between providers that share a link', async () => {
    const { wrapper } = await open(
      path,
      [],
      [web, { ...other, accessRequest: web.accessRequest }],
    )
    expect(
      wrapper.findAll('a').filter((a) => a.text().startsWith('Continue to')),
    ).toHaveLength(1)
  })

  it('names the providers that gave no link beside the buttons of the others', async () => {
    const { wrapper } = await open(path, [], [web, third])
    const alert = wrapper
      .findAll('[role="status"]')
      .find((n) => n.text().includes('LTS'))!
    expect(alert.text()).toContain(
      'LTS has not said where to send a request yet.',
    )
    expect(
      wrapper.findAll('a').filter((a) => a.text().startsWith('Continue to')),
    ).toHaveLength(1)
  })

  it('narrows to one provider from the query of a provider row', async () => {
    const { wrapper } = await open(`${path}?provider=IDM`, [], [web, other])
    const go = wrapper
      .findAll('a')
      .filter((a) => a.text().startsWith('Continue to'))
    expect(go.map((a) => a.attributes('href'))).toEqual([
      'https://ask.example/idm',
    ])
    expect(wrapper.get('dl').text()).toContain('IDM')
    expect(wrapper.get('dl').text()).not.toContain('A22')
  })

  it('does the same across the closed distributions of a dataset', async () => {
    const { wrapper } = await open(
      '/datasets/parking/request',
      [
        summary('parking.a', [web]),
        summary('parking.b', [other]),
        summary('parking.old', [third]),
      ].map((item, index) =>
        index === 2 ? { ...item, lifecycle: 'retired' } : item,
      ),
      [],
    )
    const go = wrapper
      .findAll('a')
      .filter((a) => a.text().startsWith('Continue to'))
    expect(go).toHaveLength(2)
    expect(wrapper.get('dl').text()).toContain('2 distributions of Parking')
    expect(wrapper.text()).not.toContain('LTS')
  })
})
