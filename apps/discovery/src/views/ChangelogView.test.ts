import { flushPromises, mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it } from 'vitest'
import { RouterView } from 'vue-router'
import {
  breakingRemoval,
  changelogPage,
  release,
} from '../../test/changelog.ts'
import {
  listedRows,
  pickRow,
  typeInto,
} from '@opendatahub/catalog-ui/testing/search-select'
import { appPlugins, fakeCatalog, ok } from '../../test/support.ts'

type Query = Record<string, unknown>

// The router loads the page on demand; the first test must not pay for that on a loaded machine.
beforeAll(() => import('./ChangelogView.vue'), 30_000)

async function open(path: string, total?: number) {
  const queries: Query[] = []
  const client = fakeCatalog({
    '/v1/changelog': (init) => {
      const query = (init as { params: { query: Query } }).params.query
      queries.push(query)
      return ok(
        changelogPage([breakingRemoval, release], {
          total,
          pagenumber: query.pagenumber as number,
        }),
      )
    },
    '/v1/collections': () =>
      ok({
        items: [
          {
            id: 'parking-stations',
            detail: { en: { title: 'Parking stations' } },
          },
        ],
        total: 1,
        totalPages: 1,
        pagenumber: 1,
        pagesize: 200,
      }),
    '/v1/providers': () => ok({ items: [{ id: 'a22', name: 'A22' }] }),
    '/v1/data-services': () => ok({ items: [] }),
    '/v1/tools': () => ok({ items: [] }),
  })
  const { plugins, router } = appPlugins(client)
  await router.push(path)
  const wrapper = mount(RouterView, {
    global: { plugins },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, router, queries }
}

describe('the changelog page', () => {
  it('lists the entries under the month they were published in, newest first', async () => {
    const { wrapper } = await open('/changelog')
    expect(wrapper.get('h1').text()).toBe('Changelog')
    const months = wrapper.findAll('section h2').map((h) => h.text())
    expect(months).toEqual(['December 2026', 'November 2026'])
    expect(wrapper.text()).toContain('The flat endpoint drops scode')
    expect(wrapper.text()).toContain('2 entries')
    expect(
      wrapper.find(`a[href="/changelog/${breakingRemoval.id}"]`).exists(),
    ).toBe(true)
    wrapper.unmount()
  })

  it('counts each kind and severity from the facets, and a missing value as 0', async () => {
    const { wrapper } = await open('/changelog')
    const row = (label: string) =>
      wrapper
        .findAll('label')
        .find((element) => element.text().startsWith(label))!
        .text()
    expect(row('Removal')).toContain('1')
    expect(row('Maintenance')).toContain('0')
    wrapper.unmount()
  })

  it('reads the filters and the page from the address into the request', async () => {
    const { wrapper, queries } = await open(
      '/changelog?subject=collection:parking-stations&kind=removal&kind=release&severity=breaking&page=2',
      60,
    )
    expect(queries.at(-1)).toEqual({
      subject: ['collection:parking-stations'],
      kind: ['removal', 'release'],
      severity: ['breaking'],
      pagenumber: 2,
      pagesize: 20,
    })
    const chips = wrapper.text()
    expect(chips).toContain('Parking stations')
    expect(chips).toContain('Removal')
    wrapper.unmount()
  })

  it('writes a ticked kind into the address and starts again at page 1', async () => {
    const { wrapper, router } = await open('/changelog?page=2', 60)
    const box = wrapper
      .findAll('label')
      .find((element) => element.text().startsWith('Deprecation'))!
      .find('input')
    await box.setValue(true)
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ kind: 'deprecation' })
    wrapper.unmount()
  })

  it('adds a subject picked from the list as a filter, and empties the field', async () => {
    const { wrapper, router } = await open('/changelog')
    const input = wrapper.get('input[role=combobox]')
    await typeInto(input, 'a2')
    expect(listedRows()).toEqual(['A22Provider'])
    await pickRow('provider:a22')
    expect(router.currentRoute.value.query).toEqual({ subject: 'provider:a22' })
    expect((input.element as HTMLInputElement).value).toBe('')
    wrapper.unmount()
  })

  it('takes a page beyond the last back to the last one', async () => {
    const { wrapper, router } = await open('/changelog?page=9', 30)
    await flushPromises()
    expect(router.currentRoute.value.query.page).toBe('2')
    wrapper.unmount()
  })
})
