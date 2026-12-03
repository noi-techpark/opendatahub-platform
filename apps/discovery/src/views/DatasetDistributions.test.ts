import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { RouterView } from 'vue-router'
import { appPlugins, fakeCatalog, ok } from '../../test/support.ts'

const bolzano = {
  provider: { id: 'municipality-of-bolzano', name: 'Municipality of Bolzano' },
  technicalProvider: { id: 'noi-techpark', name: 'NOI Techpark' },
  license: 'CC0-1.0',
  closed: false,
}
const sasa = { provider: { name: 'SASA' }, license: 'CC-BY-4.0', closed: false }
const closed = { provider: { name: 'Private operator' }, closed: true }

function distribution(id: string, extra: object = {}) {
  return {
    id: `bus.${id}`,
    datasetId: 'bus',
    title: { en: `Title ${id}` },
    standard: { name: 'gtfs' },
    mediaType: 'application/zip',
    nature: 'static',
    lifecycle: 'supported',
    closed: false,
    accessURL: 'https://api.example/',
    health: 'reachable',
    providers: [bolzano],
    ...extra,
  }
}

const dataset = {
  id: 'bus',
  detail: { en: { title: 'Bus', description: 'Buses.' } },
  hasLanguage: ['en'],
  categories: ['mobility'],
  tags: [],
  standards: [],
  natures: [],
  licenses: [],
  owners: [],
  access: 'open',
  dataServices: [],
}

async function open(
  distributions: object[],
  path = '/datasets/bus',
  over: object = {},
) {
  const client = fakeCatalog({
    '/v1/datasets/{id}': () => ok({ ...dataset, ...over, distributions }),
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

const rows = (wrapper: VueWrapper) => wrapper.findAll('tbody tr')
const titles = (wrapper: VueWrapper) =>
  rows(wrapper).map((row) => row.find('a')!.text())
const button = (wrapper: VueWrapper, name: string) =>
  wrapper.findAll('button').find((item) => item.text().startsWith(name))!
const pager = (wrapper: VueWrapper) =>
  wrapper.get('nav[aria-label="Pages of distributions"]')
const query = (router: Awaited<ReturnType<typeof open>>['router']) =>
  router.currentRoute.value.query

const many = Array.from({ length: 25 }, (_, index) =>
  distribution(`d${String(index).padStart(2, '0')}`),
)

const mixed = [
  distribution('alpha', { modified: '2026-11-20T08:00:00Z' }),
  distribution('bravo', {
    standard: { name: 'siri' },
    nature: 'realtime',
    health: 'unreachable',
    providers: [sasa, bolzano],
  }),
  distribution('charlie', {
    nature: 'realtime',
    lifecycle: 'beta',
    providers: [closed],
  }),
  distribution('delta', { nature: 'archive', providers: [] }),
]

describe('the table of distributions', () => {
  it('shows the provider and the license of each row, and a dash when the catalog sends none', async () => {
    const { wrapper } = await open(mixed)
    const [alpha, bravo, charlie, delta] = rows(wrapper)
    expect(alpha!.text()).toContain('Municipality of Bolzano')
    expect(alpha!.text()).toContain('via NOI Techpark')
    expect(alpha!.text()).toContain('CC0-1.0')
    expect(bravo!.text()).toContain('+1')
    expect(bravo!.text()).toContain('2 providers')
    expect(charlie!.text()).toContain('Given with access')
    expect(delta!.text()).toContain('—')
    expect(charlie!.text()).toContain('Beta')
    expect(alpha!.text()).not.toMatch(/Reachable|Unreachable|Supported/)
  })

  it('says no licence, as quiet text, for an open provider that has none', async () => {
    const { wrapper } = await open([
      distribution('x', {
        providers: [{ provider: { name: 'Open co' }, closed: false }],
      }),
    ])
    const cell = rows(wrapper)[0]!
    expect(cell.text()).toContain('No licence')
    expect(cell.html()).not.toContain('bg-warning-soft')
  })

  it('shows the type as a chip and the updates with the nature, under the headings of the prototype', async () => {
    const { wrapper } = await open(mixed)
    expect(
      wrapper
        .findAll('thead th')
        .map((th) => th.text())
        .filter(Boolean),
    ).toEqual(['Distribution', 'Type', 'Updates', 'Provider', 'Licence'])
    const [alpha, bravo] = rows(wrapper)
    expect(alpha!.text()).toContain('GTFS')
    expect(alpha!.text()).toContain('Static')
    expect(bravo!.text()).toContain('SIRI')
    expect(bravo!.text()).toContain('Realtime')
  })

  it('has no technical details: no media type, no identifier, no health', async () => {
    const { wrapper } = await open(mixed)
    const text = wrapper.get('table').text()
    expect(text).not.toContain('application/')
    expect(text).not.toContain('bus.alpha')
    expect(wrapper.find('input[type="checkbox"]').exists()).toBe(false)
    expect(text).not.toMatch(/Technical details/i)
  })

  it('makes the whole row one link to the distribution, beside the links to registered providers', async () => {
    const { wrapper } = await open(mixed)
    const row = rows(wrapper)[0]!
    expect(row.findAll('a').map((a) => a.attributes('href'))).toEqual([
      '/distributions/bus.alpha',
      '/providers/municipality-of-bolzano',
      '/providers/noi-techpark',
    ])
    const link = row.get('a')
    expect(link.attributes('href')).toBe('/distributions/bus.alpha')
    expect(link.attributes('data-row-link')).toBeDefined()
    expect(link.classes()).not.toContain('after:absolute')
    expect(row.classes()).toContain('cursor-pointer')
  })

  it('passes a click on the row to its link, but not one on a control of the row or on a selection', async () => {
    const { wrapper } = await open(
      [
        distribution('x', {
          closed: true,
          providers: [
            {
              provider: { id: 'a22', name: 'A22' },
              closed: true,
              accessRequest: 'https://ask.example/a',
            },
          ],
        }),
      ],
      '/datasets/bus',
      { access: 'closed' },
    )
    const row = rows(wrapper)[0]!
    const opened = vi.fn()
    row.get('a[data-row-link]').element.addEventListener('click', opened)
    await row.get('td:nth-child(2)').trigger('click')
    expect(opened).toHaveBeenCalledTimes(1)
    const ask = row
      .findAll('a')
      .find((a) => a.attributes('href')?.endsWith('/request'))!
    await ask.trigger('click')
    expect(opened).toHaveBeenCalledTimes(1)
  })

  it('keeps the providers after the first reachable in a popover, with a name', async () => {
    const { wrapper } = await open(mixed)
    const more = rows(wrapper)[1]!.get('button[title="All providers"]')
    expect(more.text()).toBe('+1 All providers')
    await more.trigger('click')
    await flushPromises()
    expect(document.body.textContent).toContain('Municipality of Bolzano')
  })

  it('treats a catalog that sends no providers as a list without any', async () => {
    const legacy = mixed.map((item) => {
      const rest: Partial<typeof item> = { ...item }
      delete rest.providers
      return rest
    })
    const { wrapper } = await open(legacy)
    expect(rows(wrapper)).toHaveLength(4)
    expect(button(wrapper, 'Filters')).toBeDefined()
    await button(wrapper, 'Filters').trigger('click')
    expect(wrapper.text()).not.toContain('Find a provider')
  })
})

describe('access in the table', () => {
  const request = {
    provider: { id: 'a22', name: 'A22' },
    closed: true,
    accessRequest: 'https://ask.example/a22',
  }
  const partly = [
    distribution('open1'),
    distribution('closed1', { closed: true, providers: [request] }),
    distribution('closed2', {
      closed: true,
      providers: [{ provider: { name: 'IDM' }, closed: true }],
    }),
  ]
  const segment = (wrapper: VueWrapper, name: string) =>
    wrapper
      .findAll('[role="radio"], button[data-state]')
      .find((item) => item.text().startsWith(name))!

  it('has no access column and no choice between open and on request for open data', async () => {
    const { wrapper } = await open([distribution('a'), distribution('b')])
    expect(wrapper.get('thead').text()).not.toContain('Access')
    expect(wrapper.text()).not.toContain('On request')
    await button(wrapper, 'Filters').trigger('click')
    expect(segment(wrapper, 'All')).toBeUndefined()
  })

  it('marks the rows on request with the tag and, where the provider says where to ask, a link to the request step', async () => {
    const { wrapper } = await open(partly, '/datasets/bus', {
      access: 'partly',
    })
    const [closed1, closed2, open1] = rows(wrapper)
    expect(wrapper.get('thead').text()).toContain('Access')
    expect(open1!.text()).toContain('Open')
    expect(open1!.text()).not.toContain('On request')
    expect(closed1!.text()).toContain('On request')
    expect(closed1!.classes().join(' ')).not.toMatch(/warning/)
    const asks = (row: typeof closed1) =>
      row!.findAll('a').filter((a) => a.text() === 'Request access')
    const [ask, ...more] = asks(closed1)
    expect(more).toEqual([])
    expect(ask!.attributes('href')).toBe('/distributions/bus.closed1/request')
    expect(ask!.attributes('aria-label')).toBe(
      'Request access to Title closed1',
    )
    expect(closed2!.text()).toContain('On request')
    expect(asks(closed2)).toEqual([])
  })

  it('shows the licence of closed data as given with the access, quietly, never as a warning', async () => {
    const { wrapper } = await open(partly, '/datasets/bus', {
      access: 'partly',
    })
    const closed = rows(wrapper)[0]!
    expect(closed.text()).toContain('Given with access')
    expect(closed.text()).not.toContain('No licence')
  })

  it('narrows to the distributions on request from the choice, which the URL holds', async () => {
    const { wrapper, router } = await open(partly, '/datasets/bus', {
      access: 'partly',
    })
    await button(wrapper, 'Filters').trigger('click')
    expect(segment(wrapper, 'All').text()).toContain('3')
    expect(segment(wrapper, 'Open').text()).toContain('1')
    await segment(wrapper, 'On request').trigger('click')
    await flushPromises()
    expect(query(router).access).toBe('closed')
    expect(titles(wrapper)).toEqual(['Title closed1', 'Title closed2'])
    await segment(wrapper, 'All').trigger('click')
    await flushPromises()
    expect(query(router).access).toBeUndefined()
    expect(rows(wrapper)).toHaveLength(3)
  })

  it('offers the choice only for a dataset that is partly on request', async () => {
    const closedThroughout = [
      distribution('c1', { closed: true, providers: [request] }),
      distribution('c2', { closed: true, providers: [request] }),
    ]
    const { wrapper } = await open(closedThroughout, '/datasets/bus', {
      access: 'closed',
    })
    expect(wrapper.get('thead').text()).toContain('Access')
    await button(wrapper, 'Filters').trigger('click')
    expect(segment(wrapper, 'All')).toBeUndefined()
  })

  it('ignores and strips a choice the page does not offer, and resets it with Clear filters', async () => {
    const open_ = await open(
      [distribution('a'), distribution('b')],
      '/datasets/bus?access=closed',
      { access: 'open' },
    )
    expect(rows(open_.wrapper)).toHaveLength(2)
    await flushPromises()
    expect(query(open_.router).access).toBeUndefined()

    const { wrapper, router } = await open(
      partly,
      '/datasets/bus?access=open&q=zzz',
      { access: 'partly' },
    )
    expect(wrapper.text()).toContain('No distribution matches')
    await button(wrapper, 'Clear filters').trigger('click')
    await flushPromises()
    expect(query(router).access).toBeUndefined()
    expect(rows(wrapper)).toHaveLength(3)
  })

  it('counts open and on request over what is still served, as the dataset does', async () => {
    const withRetired = [
      ...partly,
      distribution('old', {
        closed: true,
        lifecycle: 'retired',
        providers: [request],
      }),
    ]
    const { wrapper } = await open(withRetired, '/datasets/bus', {
      access: 'partly',
    })
    await button(wrapper, 'Filters').trigger('click')
    expect(segment(wrapper, 'All').text()).toContain('4')
    expect(segment(wrapper, 'Open').text()).toContain('1')
    expect(segment(wrapper, 'On request').text()).toContain('2')
    await segment(wrapper, 'On request').trigger('click')
    await flushPromises()
    expect(titles(wrapper)).not.toContain('Title old')
  })

  it('reads the choice from a link', async () => {
    const { wrapper } = await open(partly, '/datasets/bus?access=open', {
      access: 'partly',
    })
    expect(titles(wrapper)).toEqual(['Title open1'])
  })
})

describe('the pages of the table', () => {
  it('has one pager, below the table, with the range and the page size beside it, and none above', async () => {
    const { wrapper } = await open(many)
    expect(rows(wrapper)).toHaveLength(10)
    expect(
      wrapper.findAll('nav[aria-label="Pages of distributions"]'),
    ).toHaveLength(1)
    const footer = pager(wrapper).element.parentElement!
    expect(footer.textContent).toContain('1–10 of 25')
    expect(footer.textContent).toContain('Per page')
    expect(
      wrapper
        .get('table')
        .element.compareDocumentPosition(pager(wrapper).element) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('has no line counting the distributions, until a filter narrows them', async () => {
    const { wrapper } = await open(many)
    expect(wrapper.find('p.font-semibold[role="status"]').exists()).toBe(false)
    const narrowed = await open(many, '/datasets/bus?q=d01')
    expect(narrowed.wrapper.text()).toContain('1 of 25 distributions match')
  })

  it('keeps sort in the filters, not in the toolbar', async () => {
    const { wrapper, router } = await open(many)
    expect(wrapper.text()).not.toContain('Sort: Title')
    await button(wrapper, 'Filters').trigger('click')
    expect(wrapper.text()).toContain('Sort')
    const sort = wrapper
      .findAll('button')
      .find((b) => b.text().startsWith('Sort:'))!
    expect(sort).toBeDefined()
    expect(query(router).sort).toBeUndefined()
  })

  it('changes page and writes the page into the URL', async () => {
    const { wrapper, router } = await open(many)
    const next = pager(wrapper).get('button[aria-label="Next page"]')
    await next.trigger('click')
    await flushPromises()
    expect(query(router).page).toBe('2')
    expect(titles(wrapper)[0]).toBe('Title d10')
    await pager(wrapper).get('button[aria-label="Page 3"]').trigger('click')
    await flushPromises()
    expect(query(router).page).toBe('3')
    expect(rows(wrapper)).toHaveLength(5)
    expect(pager(wrapper).text()).toContain('21–25 of 25')
    router.back()
    await flushPromises()
    expect(query(router).page).toBe('2')
  })

  it('starts again at page 1 when a filter changes', async () => {
    const { wrapper, router } = await open(
      [...many, distribution('sasa', { providers: [sasa] })],
      '/datasets/bus?page=3',
    )
    expect(query(router).page).toBe('3')
    await button(wrapper, 'Filters').trigger('click')
    await wrapper
      .findAll('input[type="checkbox"]')
      .find((box) =>
        box.element.closest('label')?.textContent?.includes('SASA'),
      )!
      .setValue(true)
    await flushPromises()
    expect(query(router).provider).toBe('SASA')
    expect(query(router).page).toBeUndefined()
    expect(rows(wrapper)).toHaveLength(1)
  })

  it('shows the last page for a link to one past it, without rewriting the link', async () => {
    const { router, wrapper } = await open(many, '/datasets/bus?page=9')
    await new Promise((resolve) => setTimeout(resolve, 300))
    await flushPromises()
    expect(query(router).page).toBe('9')
    expect(rows(wrapper)).toHaveLength(5)
    expect(pager(wrapper).text()).toContain('21–25 of 25')
  })

  it('offers the page sizes and keeps the one of the link', async () => {
    const { wrapper } = await open(many, '/datasets/bus?pagesize=20')
    expect(rows(wrapper)).toHaveLength(20)
    expect(pager(wrapper).text()).toContain('1–20 of 25')
  })
})

describe('the filters of the table', () => {
  it('narrows the table to the data types of the link', async () => {
    const { wrapper } = await open(mixed, '/datasets/bus?nature=realtime')
    expect(titles(wrapper)).toEqual(['Title bravo', 'Title charlie'])
    expect(wrapper.text()).toContain('2 of 4 distributions match')
  })

  it('shows a chip for each filter and takes one off, or all, with its button', async () => {
    const { wrapper, router } = await open(
      mixed,
      '/datasets/bus?provider=SASA&provider=Private+operator&license=none&q=title',
    )
    const group = wrapper.get('[role="group"][aria-labelledby]')
    expect(group.text()).toContain('Provider: SASA')
    expect(group.text()).toContain('Provider: Private operator')
    expect(group.text()).toContain('Licence: No licence')
    expect(group.text()).toContain('Search: “title”')
    await group.get('button[aria-label$="Provider: SASA"]').trigger('click')
    await flushPromises()
    expect(query(router).provider).toBe('Private operator')
    await button(wrapper, 'Clear all').trigger('click')
    await flushPromises()
    expect(query(router)).toEqual({})
    expect(rows(wrapper)).toHaveLength(4)
  })

  it('counts the filters on the button', async () => {
    const { wrapper } = await open(
      mixed,
      '/datasets/bus?nature=realtime&nature=archive&lifecycle=beta',
    )
    expect(wrapper.text()).toContain('Filters (3)')
  })

  it('counts each value with the other filters applied and disables one with no match unless selected', async () => {
    const { wrapper } = await open(mixed, '/datasets/bus?provider=SASA')
    await button(wrapper, 'Filters').trigger('click')
    const box = (label: string) =>
      wrapper
        .findAll('input[type="checkbox"]')
        .find((item) =>
          item.element.closest('label')?.textContent?.includes(label),
        )!
    expect((box('GTFS').element as HTMLInputElement).disabled).toBe(true)
    expect((box('SIRI').element as HTMLInputElement).disabled).toBe(false)
    expect(box('SIRI').element.closest('label')!.textContent).toContain('1')
    const provider = box('Private operator')
    expect((provider.element as HTMLInputElement).disabled).toBe(false)
  })

  it('keeps a value selected even when no distribution has it any more', async () => {
    const { wrapper } = await open(
      mixed,
      '/datasets/bus?standard=gtfs&provider=SASA',
    )
    await button(wrapper, 'Filters').trigger('click')
    const gtfs = wrapper
      .findAll('input[type="checkbox"]')
      .find((item) =>
        item.element.closest('label')?.textContent?.includes('GTFS'),
      )!
    expect((gtfs.element as HTMLInputElement).disabled).toBe(false)
    expect((gtfs.element as HTMLInputElement).checked).toBe(true)
  })

  it('searches the title, the id and the providers, and starts again at page 1', async () => {
    const { wrapper, router } = await open(mixed)
    await wrapper
      .get('input[type="text"], input:not([type])')
      .setValue('noi tech')
    await vi.waitFor(() => expect(query(router).q).toBe('noi tech'))
    expect(titles(wrapper)).toEqual(['Title alpha', 'Title bravo'])
    expect(query(router).page).toBeUndefined()
  })

  it('says when nothing matches and clears the filters from there', async () => {
    const { wrapper, router } = await open(mixed, '/datasets/bus?q=zeppelin')
    expect(wrapper.text()).toContain('No distribution matches these filters.')
    expect(rows(wrapper)).toHaveLength(0)
    await button(wrapper, 'Clear filters').trigger('click')
    await flushPromises()
    expect(query(router)).toEqual({})
    expect(rows(wrapper)).toHaveLength(4)
  })

  it('orders by provider and by the last change', async () => {
    const { wrapper } = await open(mixed, '/datasets/bus?sort=provider')
    expect(titles(wrapper)[0]).toBe('Title delta')
    const latest = await open(mixed, '/datasets/bus?sort=modified')
    expect(titles(latest.wrapper)[0]).toBe('Title alpha')
  })

  it('says a dataset has 1 provider in the singular', async () => {
    const { wrapper } = await open([distribution('solo')])
    await button(wrapper, 'Filters').trigger('click')
    expect(wrapper.text()).toContain('1 provider')
    expect(wrapper.text()).not.toContain('1 providers')
  })

  it('offers the filters as a dialog only where they open as one', async () => {
    const { wrapper } = await open(mixed)
    expect(
      button(wrapper, 'Filters').attributes('aria-haspopup'),
    ).toBeUndefined()
  })
})
