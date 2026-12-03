import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { RouterView } from 'vue-router'
import { appPlugins, fakeCatalog, ok } from '../../test/support.ts'

const web = {
  provider: { id: 'a22', name: 'A22' },
  closed: true,
  accessRequest: 'https://ask.example/a22',
}
const mail = {
  provider: { name: 'IDM' },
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
  language: 'en' | 'it' | 'de' = 'en',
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
  const { plugins, router } = appPlugins(client, language)
  await router.push(path)
  const wrapper = mount(RouterView, {
    global: { plugins },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, router }
}

const writeButtons = (wrapper: ReturnType<typeof mount>) =>
  wrapper.findAll('a').filter((a) => a.text() === 'Send request')

const mailParts = (href: string | undefined) => {
  const [head, query] = href!.split('?') as [string, string]
  const params = new URLSearchParams(query)
  return { to: head, subject: params.get('subject'), body: params.get('body') }
}

const hrefs = (wrapper: ReturnType<typeof mount>) =>
  Object.fromEntries(
    wrapper.findAll('a').map((a) => [a.text(), a.attributes('href')]),
  )

describe('the request step of a distribution', () => {
  const path = '/distributions/parking.inventory/request'

  it('says what the data is, who decides, where the request goes and what happens next', async () => {
    const { wrapper } = await open(path, [], [web])
    expect(wrapper.get('h1').text()).toBe('Request access')
    const text = wrapper.text()
    expect(text).toContain('to Parking inventory')
    expect(wrapper.get('dl').text()).toContain('Parking inventory')
    expect(wrapper.get('dl').text()).toContain('A22')
    expect(wrapper.get('dl').text()).toContain('help@example.org')
    expect(text).not.toContain('What to write')
    expect(text).toContain('What happens next')
    expect(text).toContain('A22 decides who may use this data.')
  })

  it('writes to the help address with a prefilled email, in the same tab, when the provider gave a web link', async () => {
    const { wrapper } = await open(path, [], [web])
    const go = writeButtons(wrapper)
    expect(go).toHaveLength(1)
    expect(go[0]!.attributes('target')).toBeUndefined()
    expect(go[0]!.classes()).toContain('bg-primary')
    const { to, subject, body } = mailParts(go[0]!.attributes('href'))
    expect(to).toBe('mailto:help@example.org')
    expect(subject).toBe('Access request: Parking inventory')
    expect(body).toContain('Dataset: Parking (parking)')
    expect(body).toContain(
      'Distribution: Parking inventory (parking.inventory)',
    )
    expect(body).toContain(
      'Page: https://discovery.example/distributions/parking.inventory',
    )
    expect(body).toContain('Decided by: A22')
    expect(wrapper.text()).toContain('help@example.org')
    expect(wrapper.find('a[href^="https://ask"]').exists()).toBe(false)
    expect(wrapper.text()).not.toMatch(
      /\d+ (days|hours)|within|You have access/i,
    )
  })

  it('writes to the provider’s own address for a mailto request', async () => {
    const { wrapper } = await open(path, [], [mail])
    const go = writeButtons(wrapper)
    expect(mailParts(go[0]!.attributes('href')).to).toBe(
      'mailto:ask@example.org',
    )
    expect(wrapper.get('dl').text()).toContain('ask@example.org')
    expect(wrapper.text()).toContain('Opens your email program')
  })

  it('shows the address as text with a button that copies it', async () => {
    const { wrapper } = await open(path, [], [mail])
    expect(wrapper.text()).toContain('ask@example.org')
    expect(
      wrapper.find('button[aria-label="Copy the email address"]').exists(),
    ).toBe(true)
  })

  it('writes the email in the language of the page', async () => {
    const { wrapper } = await open(path, [], [web], 'de')
    const href = wrapper.get('a[href^="mailto:"]').attributes('href')
    const { subject } = mailParts(href)
    expect(subject).toBe('Zugangsanfrage: Parking inventory')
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

  it('writes to the help address when no provider says where to ask', async () => {
    const { wrapper } = await open(
      path,
      [],
      [{ provider: { id: 'a22', name: 'A22' }, closed: true }],
    )
    const go = writeButtons(wrapper)
    expect(go).toHaveLength(1)
    expect(mailParts(go[0]!.attributes('href')).to).toBe(
      'mailto:help@example.org',
    )
    expect(hrefs(wrapper).Cancel).toBe('/distributions/parking.inventory')
  })

  it('says the data is open, and sends nothing, for a distribution that is open', async () => {
    const { wrapper } = await open(
      path,
      [],
      [{ provider: { id: 'a22', name: 'A22' }, closed: false }],
    )
    expect(wrapper.text()).toContain('This data is open')
    expect(wrapper.text()).not.toContain('What to write')
    expect(writeButtons(wrapper)).toHaveLength(0)
  })
})

describe('the request step of a dataset', () => {
  const path = '/datasets/parking/request'

  it('asks for every distribution on request at once', async () => {
    const { wrapper } = await open(
      path,
      [
        summary('parking.a', [web]),
        summary('parking.b', [
          web,
          { provider: { name: 'IDM' }, closed: true },
        ]),
        summary('parking.open', [
          { provider: { name: 'Open' }, closed: false },
        ]),
      ],
      [],
    )
    expect(wrapper.get('dl').text()).toContain('2 distributions of Parking')
    expect(wrapper.get('dl').text()).toContain('A22 and IDM')
    expect(wrapper.text()).toContain(
      'A22 and IDM decide who may use this data.',
    )
    expect(hrefs(wrapper).Cancel).toBe('/datasets/parking')
    const { to, subject, body } = mailParts(
      writeButtons(wrapper)[0]!.attributes('href'),
    )
    expect(to).toBe('mailto:help@example.org')
    expect(subject).toBe('Access request: Parking')
    expect(body).toContain('Dataset: Parking (parking)')
    expect(body).toContain('Page: https://discovery.example/datasets/parking')
    expect(body).not.toContain('Distribution: ')
  })
})

describe('the request step with several closed providers', () => {
  const path = '/distributions/parking.inventory/request'
  const other = {
    provider: { name: 'IDM' },
    closed: true,
    accessRequest: 'mailto:idm@example.org',
  }
  const third = { provider: { name: 'LTS' }, closed: true }

  it('has one button per address, each naming its providers, and the first is primary', async () => {
    const { wrapper } = await open(path, [], [web, other])
    const go = writeButtons(wrapper)
    expect(go.map((a) => mailParts(a.attributes('href')).to)).toEqual([
      'mailto:help@example.org',
      'mailto:idm@example.org',
    ])
    expect(go[0]!.classes()).toContain('bg-primary')
    expect(go[1]!.classes()).not.toContain('bg-primary')
    expect(wrapper.text()).toContain('For A22')
    expect(wrapper.text()).toContain('For IDM')
    expect(wrapper.text()).toContain('You send a request to each address below')
  })

  it('shares one button between providers that go to the same address', async () => {
    const { wrapper } = await open(path, [], [web, third])
    const go = writeButtons(wrapper)
    expect(go).toHaveLength(1)
    expect(mailParts(go[0]!.attributes('href')).body).toContain(
      'Decided by: A22 and LTS',
    )
  })

  it('narrows to one provider from the query of a provider row', async () => {
    const { wrapper } = await open(`${path}?provider=IDM`, [], [web, other])
    expect(
      writeButtons(wrapper).map((a) => mailParts(a.attributes('href')).to),
    ).toEqual(['mailto:idm@example.org'])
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
    expect(writeButtons(wrapper)).toHaveLength(2)
    expect(wrapper.get('dl').text()).toContain('2 distributions of Parking')
    expect(wrapper.text()).not.toContain('LTS')
  })
})
