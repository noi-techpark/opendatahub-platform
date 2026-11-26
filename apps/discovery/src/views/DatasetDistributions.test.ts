import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { RouterView } from 'vue-router'
import { appPlugins, fakeCatalog, ok } from '../../test/support.ts'

const bolzano = {
  name: 'Municipality of Bolzano',
  technicalProvider: 'NOI Techpark',
  license: 'CC0-1.0',
  closed: false,
}
const sasa = { name: 'SASA', license: 'CC-BY-4.0', closed: false }
const closed = { name: 'Private operator', closed: true }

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
  closed: false,
  dataServices: [],
}

async function open(distributions: object[], path = '/datasets/bus') {
  const client = fakeCatalog({
    '/v1/datasets/{id}': () => ok({ ...dataset, distributions }),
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
const pager = (wrapper: VueWrapper, label: string) =>
  wrapper.get(`nav[aria-label="${label}"]`)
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
    expect(charlie!.text()).toContain('No licence')
    expect(charlie!.text()).toContain('Closed')
    expect(delta!.text()).toContain('—')
    expect(alpha!.text().replace(/\s+/g, ' ')).toContain(
      'Reachable · 20 Nov 2026',
    )
    expect(bravo!.text()).toContain('Unreachable')
    expect(charlie!.text()).toContain('R&D / Beta')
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

describe('the pages of the table', () => {
  it('has a pager above and one below the table, both showing the range', async () => {
    const { wrapper } = await open(many)
    expect(rows(wrapper)).toHaveLength(10)
    expect(pager(wrapper, 'Distributions, top').text()).toContain('1–10 of 25')
    expect(pager(wrapper, 'Distributions, bottom').text()).toContain(
      '1–10 of 25',
    )
  })

  it('changes page from either pager and writes the page into the URL', async () => {
    const { wrapper, router } = await open(many)
    const next = pager(wrapper, 'Distributions, bottom').get(
      'button[aria-label="Next page"]',
    )
    await next.trigger('click')
    await flushPromises()
    expect(query(router).page).toBe('2')
    expect(titles(wrapper)[0]).toBe('Title d10')
    await pager(wrapper, 'Distributions, top')
      .get('button[aria-label="Page 3"]')
      .trigger('click')
    await flushPromises()
    expect(query(router).page).toBe('3')
    expect(rows(wrapper)).toHaveLength(5)
    expect(pager(wrapper, 'Distributions, top').text()).toContain('21–25 of 25')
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
    expect(pager(wrapper, 'Distributions, top').text()).toContain('21–25 of 25')
  })

  it('offers the page sizes and keeps the one of the link', async () => {
    const { wrapper } = await open(many, '/datasets/bus?pagesize=20')
    expect(rows(wrapper)).toHaveLength(20)
    expect(pager(wrapper, 'Distributions, top').text()).toContain('1–20 of 25')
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
      '/datasets/bus?nature=realtime&nature=archive&health=unreachable',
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
