import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getDataPlan } from '@opendatahub/catalog-ui'
import { appPlugins, config, fakeCatalog } from '../../../test/support.ts'
import GetDataTab from './GetDataTab.vue'

const content = {
  id: 'museums.pois',
  datasetId: 'museums',
  detail: { en: { title: 'Museums' } },
  hasLanguage: ['en'],
  providers: [
    {
      provider: { id: 'museums-south-tyrol', name: 'Museums South Tyrol' },
      closed: false,
    },
  ],
  standard: { name: 'opendatahub-content', entity: 'Poi' },
  mediaType: 'application/json',
  nature: 'static',
  lifecycle: 'supported',
  accessURL: 'https://content.example.test/v1/Poi?tagfilter=museum',
  accessService: 'content-api',
  enhancement: { facts: [] },
  health: 'unknown',
}

const service = {
  id: 'content-api',
  title: { en: 'Content API' },
  endpointURL: 'https://content.example.test/v1',
  endpointDescription: 'https://content.example.test/v1/apispec',
  documentation: 'https://docs.example.test/content',
  authentication: 'optional',
  maxPageSize: 50,
}

const closedProviders = [
  {
    provider: { name: 'Municipality A' },
    closed: true,
    accessRequest: 'mailto:ask@example.test',
  },
  {
    provider: { name: 'Municipality B' },
    closed: true,
    accessRequest: 'https://ask.example.test/b',
  },
  { provider: { name: 'Open Provider' }, closed: false },
]

interface Options {
  distribution?: object
  service?: object | null
  language?: 'en' | 'it' | 'de'
  path?: string
}

async function open(options: Options = {}) {
  const { plugins, router } = appPlugins(
    fakeCatalog({}),
    options.language ?? 'en',
  )
  await router.push(options.path ?? '/distributions/museums.pois/get-data')
  const wrapper = mount(GetDataTab, {
    props: {
      distribution: { ...content, ...options.distribution } as never,
      service:
        options.service === null
          ? undefined
          : ({ ...service, ...options.service } as never),
      consoleUrl: config.appUrls.console,
    },
    global: { plugins },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, router }
}

const tab = (wrapper: ReturnType<typeof mount>, name: string, index = 0) =>
  wrapper.findAll('[role="tab"]').filter((t) => t.text() === name)[index]!

const headings = (wrapper: ReturnType<typeof mount>) =>
  wrapper.findAll('h2, h3').map((h) => h.text())

beforeEach(() => localStorage.clear())
afterEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

describe('the token notice', () => {
  it('still offers a token for its greater quotas when the API needs none', async () => {
    const { wrapper } = await open({
      service: { authentication: 'none' },
    })
    const notice = wrapper.get('[data-test="token-notice"]')
    expect(wrapper.text()).toContain('No token needed')
    expect(notice.text()).toContain('A token gives you greater quotas')
    expect(notice.text()).toContain('needs no token')
    expect(notice.findAll('ol li')).toHaveLength(2)
    expect(notice.text()).toContain('Create a token')
    expect(notice.text()).not.toContain('Request access')
  })

  it('offers the token guide also for a distribution without a data service', async () => {
    const { wrapper } = await open({
      service: null,
      distribution: {
        standard: { name: 'netex' },
        accessService: undefined,
        accessURL: 'https://files.example.test/netex.zip',
      },
    })
    expect(wrapper.get('[data-test="token-notice"]').text()).toContain(
      'A token gives you greater quotas',
    )
    expect(wrapper.text()).toContain('No token needed')
    expect(wrapper.find('[data-test="service-link"]').exists()).toBe(false)
  })

  it('offers an optional token with the steps and the console page', async () => {
    const { wrapper } = await open()
    const notice = wrapper.get('[data-test="token-notice"]')
    expect(wrapper.text()).toContain('Token optional')
    expect(notice.text()).toContain('A token gives you greater quotas')
    expect(notice.text()).toContain('Sign in or register')
    expect(notice.text()).toContain('OPENDATAHUB_TOKEN')
    expect(notice.findAll('ol li')).toHaveLength(3)
    const create = notice
      .findAll('a')
      .find((a) => a.text() === 'Create a token')
    expect(create?.attributes('href')).toBe(
      'https://console.example/credentials/new',
    )
    expect(notice.text()).not.toContain('Request access')
  })

  it('names the closed providers and leads to the request step of the distribution', async () => {
    const { wrapper } = await open({
      distribution: { providers: closedProviders },
    })
    const notice = wrapper.get('[data-test="token-notice"]')
    expect(wrapper.text()).toContain('Token needed for closed records')
    expect(notice.text()).toContain('This distribution has closed data')
    expect(notice.text()).toContain(
      'Municipality A and Municipality B restrict',
    )
    expect(notice.text()).not.toContain('Open Provider')
    const links = notice
      .findAll('a')
      .map((a) => [a.text(), a.attributes('href')])
    expect(links).toEqual([
      ['Request access', '/distributions/museums.pois/request'],
      ['Create a token', 'https://console.example/credentials/new'],
    ])
  })

  it('has one plain Request access button for one closed provider, and none without an address', async () => {
    const one = await open({
      distribution: { providers: [closedProviders[0]] },
    })
    expect(one.wrapper.text()).toContain('Municipality A restricts')
    expect(one.wrapper.findAll('a').map((a) => a.text())).toContain(
      'Request access',
    )

    const none = await open({
      distribution: {
        providers: [{ provider: { name: 'Municipality C' }, closed: true }],
      },
      service: null,
    })
    expect(none.wrapper.text()).toContain('Token needed for closed records')
    expect(none.wrapper.text()).not.toContain('Request access')
  })

  it('offers no request step for an address that is not a web or mail address', async () => {
    const { wrapper } = await open({
      distribution: {
        providers: [
          {
            provider: { name: 'Municipality C' },
            closed: true,
            accessRequest: 'javascript:alert(1)',
          },
        ],
      },
    })
    expect(wrapper.html()).not.toContain('javascript:')
    expect(wrapper.text()).not.toContain('Request access')
  })
})

const languages = ['curl', 'Python', 'JavaScript', 'Go', 'Java']
const ways = (wrapper: ReturnType<typeof mount>) =>
  wrapper.get('[aria-label="Ways to get this data"]')
const way = (wrapper: ReturnType<typeof mount>, name: string) =>
  ways(wrapper)
    .findAll('[role="tab"]')
    .find((t) => t.text() === name)!

describe('the code', () => {
  it('has Try it and Fetch every record as tabs, Try it first, with the language tabs inside, from the address of the distribution', async () => {
    const { wrapper } = await open()
    expect(headings(wrapper)).toEqual([
      'Get this data in your code',
      'Address',
      'What this request does',
      'Good to know',
    ])
    const outer = ways(wrapper).findAll('[role="tab"]')
    expect(outer.map((t) => t.text())).toEqual(['Try it', 'Fetch every record'])
    expect(outer[0]!.attributes('aria-selected')).toBe('true')
    expect(wrapper.text()).toContain(content.accessURL)
    const code = wrapper
      .findAll('[role="tabpanel"]')
      .map((el) => el.text())
      .join('\n')
    expect(code).toContain(
      'https://content.example.test/v1/Poi?tagfilter=museum&pagenumber=1&pagesize=10',
    )
    expect(code).not.toContain('pagesize=100')
  })

  it('tells the two sets of tabs apart: each is its own named tab list', async () => {
    const { wrapper } = await open()
    const lists = wrapper.findAll('[role="tablist"]')
    expect(lists.map((l) => l.attributes('aria-label'))).toEqual([
      'Ways to get this data',
      'Try it: Language of the code',
    ])
  })

  it('moves between the ways with the arrow keys, and keeps the language', async () => {
    const { wrapper, router } = await open()
    await way(wrapper, 'Try it').trigger('keydown', { key: 'ArrowRight' })
    await flushPromises()
    expect(way(wrapper, 'Fetch every record').attributes('aria-selected')).toBe(
      'true',
    )
    await vi.waitFor(() =>
      expect(router.currentRoute.value.query.way).toBe('all'),
    )
    expect(wrapper.find('[data-test="recipe-all"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="recipe-try"]').exists()).toBe(false)
  })

  it('opens on the way the link names', async () => {
    const { wrapper } = await open({
      path: '/distributions/museums.pois/get-data?way=all',
    })
    expect(way(wrapper, 'Fetch every record').attributes('aria-selected')).toBe(
      'true',
    )
    const unknown = await open({
      path: '/distributions/museums.pois/get-data?way=guess',
    })
    expect(way(unknown.wrapper, 'Try it').attributes('aria-selected')).toBe(
      'true',
    )
  })

  it('caps the page size at what the data service allows', async () => {
    const { wrapper } = await open()
    await way(wrapper, 'Fetch every record').trigger('mousedown')
    await flushPromises()
    await tab(wrapper, 'Python').trigger('mousedown')
    await flushPromises()
    expect(wrapper.text()).toContain('pagenumber=1&pagesize=50')
  })

  it('names the file, what it needs and how to run it, per language', async () => {
    const { wrapper } = await open()
    const dl = wrapper.findAll('dl').at(0)!
    expect(dl.text()).toContain('Save as')
    expect(dl.text()).toContain('museums-pois-try.sh')
    expect(dl.text()).toContain('Needs')
    expect(dl.text()).toContain('jq')
    expect(dl.text()).toContain('bash museums-pois-try.sh')
    await tab(wrapper, 'Java').trigger('mousedown')
    await flushPromises()
    expect(wrapper.findAll('dl').at(0)!.text()).toContain('TryIt.java')
    expect(wrapper.findAll('dl').at(0)!.text()).not.toContain('jq')
    await way(wrapper, 'Fetch every record').trigger('mousedown')
    await flushPromises()
    expect(wrapper.findAll('dl').at(0)!.text()).toContain('Install')
    expect(wrapper.findAll('dl').at(0)!.text()).toContain('mvn')
  })

  it('copies the plain text of the visible code with an icon button named Copy code', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    const { wrapper } = await open()
    const copy = wrapper.findAll('button[aria-label="Copy code"]')
    expect(copy).toHaveLength(1)
    expect(copy[0]!.text()).toBe('')
    await copy[0]!.trigger('click')
    await flushPromises()
    const plan = getDataPlan(content as never, service as never)
    expect(writeText).toHaveBeenCalledWith(plan.recipes[0]!.code.curl.code)
    expect(writeText.mock.calls[0]![0]).not.toContain('<span')
  })

  it('copies the address with an icon button, and says it was copied', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    const { wrapper } = await open()
    const button = wrapper.get('button[aria-label="Copy address"]')
    expect(button.text()).toBe('')
    await button.trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith(content.accessURL)
    expect(
      button.element.parentElement!.querySelector('[role="status"]')!
        .textContent,
    ).toBe('Copied')
  })
})

describe('the language of the code', () => {
  const selected = (wrapper: ReturnType<typeof mount>) =>
    wrapper
      .findAll('[role="tab"][aria-selected="true"]')
      .map((t) => t.text())
      .filter((name) => languages.includes(name))

  it('is curl when nothing says otherwise', async () => {
    const { wrapper } = await open()
    expect(selected(wrapper)).toEqual(['curl'])
  })

  it('follows the choice into the other way, writes it to the link and remembers it', async () => {
    const { wrapper, router } = await open()
    await tab(wrapper, 'Go').trigger('mousedown')
    await flushPromises()
    expect(selected(wrapper)).toEqual(['Go'])
    await way(wrapper, 'Fetch every record').trigger('mousedown')
    await flushPromises()
    expect(selected(wrapper)).toEqual(['Go'])
    await vi.waitFor(() =>
      expect(router.currentRoute.value.query.view).toBe('go'),
    )
    expect(localStorage.getItem('opendatahub.discovery.snippetLanguage')).toBe(
      'go',
    )
  })

  it('opens in the remembered language when the link has none', async () => {
    localStorage.setItem('opendatahub.discovery.snippetLanguage', 'python')
    const { wrapper } = await open()
    expect(selected(wrapper)).toEqual(['Python'])
  })

  it('writes a remembered language to the link, so a copy of the link shows what was seen', async () => {
    localStorage.setItem('opendatahub.discovery.snippetLanguage', 'java')
    const { router } = await open()
    await vi.waitFor(() =>
      expect(router.currentRoute.value.query.view).toBe('java'),
    )
  })

  it('leaves a link that names a language as it is, and writes nothing when nothing is remembered', async () => {
    const empty = await open()
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 350))
    expect(empty.router.currentRoute.value.query.view).toBeUndefined()
    localStorage.setItem('opendatahub.discovery.snippetLanguage', 'java')
    const linked = await open({
      path: '/distributions/museums.pois/get-data?view=go',
    })
    await new Promise((resolve) => setTimeout(resolve, 350))
    expect(linked.router.currentRoute.value.query.view).toBe('go')
  })

  it('prefers the link to the memory, and ignores a language it does not know', async () => {
    localStorage.setItem('opendatahub.discovery.snippetLanguage', 'python')
    const linked = await open({
      path: '/distributions/museums.pois/get-data?view=java',
    })
    expect(selected(linked.wrapper)).toEqual(['Java'])
    const unknown = await open({
      path: '/distributions/museums.pois/get-data?view=ruby',
    })
    expect(selected(unknown.wrapper)).toEqual(['Python'])
  })

  it('still works when the browser refuses to store anything', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    const { wrapper } = await open()
    expect(selected(wrapper)).toEqual(['curl'])
    await tab(wrapper, 'JavaScript', 0).trigger('mousedown')
    await flushPromises()
    expect(selected(wrapper)).toEqual(['JavaScript'])
  })
})

describe('the facts and the links', () => {
  it('link to the documentation and the OpenAPI description of the data service, in the same tab', async () => {
    const { wrapper } = await open()
    const links = wrapper
      .findAll('[data-test="service-link"]')
      .map((a) => [a.text(), a.attributes('href'), a.attributes('target')])
    expect(links).toEqual([
      [
        'Content API: documentation',
        'https://docs.example.test/content',
        undefined,
      ],
      [
        'Content API: OpenAPI description',
        'https://content.example.test/v1/apispec',
        undefined,
      ],
    ])
  })

  it('leave a link out when the service does not carry it', async () => {
    const { wrapper } = await open({
      service: { documentation: undefined },
    })
    expect(wrapper.findAll('[data-test="service-link"]')).toHaveLength(1)
  })

  it('show the request, paging and response of the API', async () => {
    const { wrapper } = await open()
    const text = wrapper.text()
    expect(text).toContain(`GET ${content.accessURL}`)
    expect(text).toContain(
      'pagenumber from 1 and pagesize (50 here, default 10)',
    )
    expect(text).toContain('Items[]')
  })
})

describe('the addresses on the page', () => {
  it('come from the catalog, the console and the data service, and nowhere else', async () => {
    const { wrapper } = await open({
      distribution: { providers: closedProviders },
    })
    const allowed = new Set([
      'content.example.test',
      'docs.example.test',
      'console.example',
      'ask.example.test',
    ])
    const html = wrapper.element.innerHTML.replaceAll(/ xmlns="[^"]*"/g, '')
    const hosts = [...html.matchAll(/https?:\/\/([^/\s"'<>&\\?#]+)/g)].map(
      (m) => m[1]!,
    )
    expect(hosts.length).toBeGreaterThan(0)
    expect(hosts.filter((host) => !allowed.has(host))).toEqual([])
  })

  it('follow the catalog it was loaded from', async () => {
    const { wrapper } = await open({
      distribution: { accessURL: 'https://other.example.test/v9/Poi' },
      service: {
        documentation: 'https://other-docs.example.test/',
        endpointDescription: 'https://other.example.test/apispec',
      },
    })
    const html = wrapper.element.innerHTML
    expect(html).toContain(
      'https://other.example.test/v9/Poi?pagenumber=1&amp;pagesize=10',
    )
    expect(html).toContain('https://other-docs.example.test/')
    expect(html).not.toContain('content.example.test')
  })
})

describe('the text', () => {
  it.each([
    ['it', 'Provalo', 'Scarica tutti i record', 'Da sapere'],
    ['de', 'Ausprobieren', 'Alle Datensätze abrufen', 'Gut zu wissen'],
  ] as const)('is %s', async (language, tryIt, all, know) => {
    const { wrapper } = await open({ language })
    const text = wrapper.text()
    expect(text).toContain(tryIt)
    expect(text).toContain(all)
    expect(text).toContain(know)
    expect(text).not.toContain('Fetch every record')
  })
})
