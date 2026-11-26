import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { server } from '../../../test/mocks/server.ts'
import {
  button,
  fieldOf,
  hasButton,
  useBindingsHarness,
} from '../../../test/bindings-support.ts'
import { pager } from '../../../test/queries.ts'
import { settle } from '../../../test/support.ts'

const { open, requestsTo } = useBindingsHarness()

describe('flows', { timeout: 20_000 }, () => {
  it('shows the active revision and its history, read-only', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows/content')
    expect(wrapper.find('h1').text()).toBe('content')
    expect(
      wrapper.find('pre[aria-label="YAML of revision 7"]').text(),
    ).toContain('name: content')
    expect(
      wrapper.find('a[href="/catalog/pipelines/flows/content/edit"]').text(),
    ).toBe('Edit flow')
    const revisions = wrapper
      .findAll('table tbody tr')
      .map((row) => row.find('td, th').text())
    expect(revisions).toEqual(['r8', 'r7Active', 'r6'])
    expect(
      wrapper
        .find('a[href="/catalog/pipelines/scripts/content.geometry"]')
        .exists(),
    ).toBe(true)
    expect(wrapper.text()).toContain('follows its active revision')
    expect(hasButton(wrapper, 'Activate')).toBe(false)
  })

  it('pages the history with a pager above and below the table', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows/content')
    expect(pager(wrapper, 'above').exists()).toBe(true)
    expect(pager(wrapper, 'below').exists()).toBe(true)
  })

  it('shows the diff of a revision against its parent', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows/content')
    await button(wrapper, 'Show the diff of revision 8').trigger('click')
    await settle(8)
    const diff = wrapper.find('pre[aria-label="Diff of revision 8"]')
    expect(diff.find('[data-kind="add"]').text()).toContain('+    when:')
    expect(diff.findAll('[data-kind="remove"]')).toHaveLength(0)
    expect(
      requestsTo(
        'GET',
        '/orchestrator/flows/content/revisions/8/diff',
      )[0]?.search.has('against'),
    ).toBe(false)
  })

  it('compares with a chosen revision', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows/content')
    await button(wrapper, 'Show the diff of revision 8').trigger('click')
    await settle(8)
    await fieldOf(wrapper, 'Compare with').setValue('6')
    await settle(8)
    expect(
      requestsTo('GET', '/orchestrator/flows/content/revisions/8/diff')
        .at(-1)
        ?.search.get('against'),
    ).toBe('6')
    expect(wrapper.text()).toContain('Revision 8 compared with revision 6.')
  })

  it('keeps the revision, the panel and the comparison in the address', async () => {
    const { wrapper, router } = await open('/catalog/pipelines/flows/content')
    await button(wrapper, 'Show the source of revision 6').trigger('click')
    await settle(8)
    expect(router.currentRoute.value.query).toEqual({
      sel: 'revision:6',
      panel: 'source',
    })
    await button(wrapper, 'Show the diff of revision 8').trigger('click')
    await settle(8)
    expect(router.currentRoute.value.query).toEqual({ sel: 'revision:8' })
    await fieldOf(wrapper, 'Compare with').setValue('6')
    await settle(8)
    expect(router.currentRoute.value.query).toEqual({
      sel: 'revision:8',
      against: '6',
    })
    router.go(-1)
    await settle(8)
    expect(router.currentRoute.value.query).toEqual({ sel: 'revision:8' })
  })

  it('opens the panel a link names', async () => {
    const { wrapper } = await open(
      '/catalog/pipelines/flows/content?sel=revision:6&panel=source',
    )
    expect(
      wrapper.find('pre[aria-label="Source of revision 6"]').text(),
    ).toContain('default: 100')
    const diff = await open(
      '/catalog/pipelines/flows/content?sel=revision:8&against=6',
    )
    expect(diff.wrapper.text()).toContain(
      'Revision 8 compared with revision 6.',
    )
  })

  it('does not take a revision the flow does not have for the first one', async () => {
    const { wrapper } = await open(
      '/catalog/pipelines/flows/content?sel=revision:9999',
    )
    expect(wrapper.text()).not.toContain('This is the first revision')
    expect(
      requestsTo('GET', '/orchestrator/flows/content/revisions/9999/diff'),
    ).toHaveLength(1)
  })

  it('says when there is no parent revision to compare with', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows/probe')
    await button(wrapper, 'Show the diff of revision 1').trigger('click')
    await settle(6)
    expect(wrapper.text()).toContain('This is the first revision')
  })

  it('shows the source of a revision', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows/content')
    await button(wrapper, 'Show the source of revision 6').trigger('click')
    await settle(8)
    expect(
      wrapper.find('pre[aria-label="Source of revision 6"]').text(),
    ).toContain('default: 100')
  })

  it('says so when the flow does not exist', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows/nope')
    expect(wrapper.text()).toContain('flow nope not found')
  })
})

describe('scripts', { timeout: 20_000 }, () => {
  it('lists the scripts with the flows that use them', async () => {
    const { wrapper } = await open('/catalog/pipelines/scripts')
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('content.geometry')
    expect(rows[0]!.text()).toContain('r4 active')
    expect(
      rows[0]!.find('a[href="/catalog/pipelines/flows/content"]').exists(),
    ).toBe(true)
  })

  it('says so when no script revision is active', async () => {
    server.use(
      http.get('*/orchestrator/scripts', () =>
        HttpResponse.json([
          {
            name: 'content.geometry',
            language: 'python',
            latestRevision: 1,
            usedBy: [],
            updatedAt: '2026-11-22T11:00:00Z',
            updatedBy: 'alice',
          },
        ]),
      ),
    )
    const { wrapper } = await open('/catalog/pipelines/scripts')
    const row = wrapper.find('tbody tr')
    expect(row.text()).toContain('No active revision')
    expect(row.text()).toContain('r1 stored, not active')
  })

  it('shows the source and the diff between revisions', async () => {
    const { wrapper } = await open(
      '/catalog/pipelines/scripts/content.geometry',
    )
    expect(
      wrapper.find('pre[aria-label="Source of revision 4"]').text(),
    ).toContain('round(lon, 6)')
    await button(wrapper, 'Show the diff of revision 4').trigger('click')
    await settle(8)
    const diff = wrapper.find('pre[aria-label="Diff of revision 4"]')
    expect(diff.find('[data-kind="remove"]').text()).toContain('[lon, lat]')
    expect(diff.find('[data-kind="add"]').text()).toContain('round(lon, 6)')
  })
})
