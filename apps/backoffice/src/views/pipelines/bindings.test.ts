import type { DOMWrapper, VueWrapper } from '@vue/test-utils'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { server } from '../../../test/mocks/server.ts'
import {
  boxOf,
  button,
  card,
  choice,
  dialogOf,
  fieldOf,
  operator,
  rowTexts,
  rowWith,
  useBindingsHarness,
  viewer,
} from '../../../test/bindings-support.ts'
import { pagerButton, pagerSummary } from '../../../test/queries.ts'
import { enterText } from '@opendatahub/catalog-ui/testing/search-select'
import { afterDebounce, settle } from '../../../test/support.ts'

const { open, requestsTo } = useBindingsHarness()

const bindings = '/catalog/pipelines/bindings'
const ruleStatic = 'Every distribution (Content, Static)'
const flowOf = (row: DOMWrapper<Element>) =>
  row.find('a[href^="/catalog/pipelines/flows/"]').text()
const bulkBar = (wrapper: VueWrapper) =>
  wrapper.find('[data-testid="bulk-bar"]')

describe('a dataset binding in the pages', { timeout: 20_000 }, () => {
  async function createFor(wrapper: VueWrapper) {
    await choice(wrapper, 'One dataset').trigger('click')
    await enterText(fieldOf(wrapper, 'Dataset'), 'museums')
    await fieldOf(wrapper, 'Every').setValue('5')
    await fieldOf(wrapper, 'Unit').setValue('minutes')
    await settle(4)
    await wrapper.find('form').trigger('submit')
    await settle(8)
  }

  it('reads like the override of a distribution in the bindings list and filters by scope', async () => {
    const { wrapper, router } = await open(`${bindings}/new?flow=probe`)
    await createFor(wrapper)
    await router.push(`${bindings}?flow=probe`)
    await settle(8)
    const row = rowWith(wrapper, 'museums · own schedule')
    expect(row.text()).toContain('every 5 minutes')
    expect(row.find('a[href="/catalog/datasets/museums"]').exists()).toBe(true)
    await router.push(`${bindings}?scope=dataset`)
    await settle(8)
    expect(
      requestsTo('GET', '/orchestrator/bindings').at(-1)?.search.get('scope'),
    ).toBe('dataset')
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
  })

  it('shows on the distribution that the dataset decides', async () => {
    const { wrapper, router } = await open(`${bindings}/new?flow=probe`)
    await createFor(wrapper)
    await router.push('/catalog/distributions/museums.pois')
    await settle(10)
    const probe = card(wrapper, 'probe')
    const decided = probe.find('[data-testid="decided-by"]')
    expect(decided.text()).toContain('museums · own schedule')
    expect(decided.text()).toContain("the dataset's settings")
    expect(decided.find('a').attributes('href')).toBe(
      `${bindings}/dataset.probe.museums.any.any`,
    )
    expect(probe.text()).toContain('every 5 minutes')
    expect(
      card(wrapper, 'content').find('[data-testid="decided-by"]').text(),
    ).toContain('own settings')
  })

  it('is overridden for one distribution from the dataset binding that wins', async () => {
    const { wrapper, router } = await open(`${bindings}/new?flow=probe`)
    await createFor(wrapper)
    await router.push('/catalog/distributions/museums.pois')
    await settle(10)
    await button(card(wrapper, 'probe'), 'Change schedule…').trigger('click')
    await settle(6)
    const dialog = dialogOf('Change the schedule of probe for one distribution')
    await fieldOf(dialog, 'Schedule').setValue('manual')
    await dialog.find('form').trigger('submit')
    await settle(10)
    expect(
      requestsTo(
        'POST',
        '/orchestrator/bindings/dataset.probe.museums.any.any/override',
      )[0]?.body,
    ).toEqual({ distributionId: 'museums.pois' })
  })
})

describe('bindings list', { timeout: 20_000 }, () => {
  it('lists every binding with its schedule, next run, last run, pause and state', async () => {
    const { wrapper } = await open(bindings)
    expect(wrapper.find('h1').text()).toBe('Bindings')
    expect(rowTexts(wrapper)).toHaveLength(7)
    const rule = rowWith(wrapper, ruleStatic)
    expect(rule.text()).not.toContain('Rule')
    expect(rule.text()).toContain('every day')
    expect(rule.text()).toContain('Paused')
    expect(rule.text()).toContain('by bob')
    expect(rule.text()).toContain('Source migrating to a new host')
    expect(rule.text()).toContain('Enabled')
    const override = rowWith(wrapper, 'museums.pois · own schedule')
    expect(override.text()).toContain('every 6 hours')
    expect(override.text()).toContain('Pinned to r6')
    expect(override.text()).toMatch(/Failed|Succeeded|Running/)
    expect(override.find('a[href^="/catalog/pipelines/runs/"]').exists()).toBe(
      true,
    )
    expect(
      wrapper
        .findAll('tbody tr')
        .some(
          (row) =>
            flowOf(row) === 'probe' &&
            row.text().includes('Every distribution'),
        ),
    ).toBe(true)
  })

  it('says manual only for a binding without a schedule and marks disabled and orphan ones', async () => {
    const { wrapper } = await open(bindings)
    const disabled = rowWith(wrapper, 'sta-public-transport.netex')
    expect(disabled.text()).toContain('Manual only')
    expect(disabled.text()).toContain('Disabled')
    expect(rowWith(wrapper, 'ghost.dist').text()).toContain(
      'Distribution removed',
    )
  })

  it('explains which binding wins once', async () => {
    const { wrapper } = await open(bindings)
    const text = wrapper.find('[data-testid="precedence"]').text()
    expect(text).toContain('the most specific one decides')
    expect(text).toContain("a distribution's own schedule")
    expect(text).not.toMatch(/override|scope/i)
  })

  it('keeps a deep link to the bindings of a flow', async () => {
    const { wrapper, router } = await open(`${bindings}?flow=content`)
    expect(router.currentRoute.value.path).toBe(bindings)
    expect(wrapper.find('h1').text()).toBe('Bindings of content')
    const rows = rowTexts(wrapper)
    expect(rows).toHaveLength(3)
    expect(rows[0]).toContain('Every distribution (Content)')
    expect(rows[1]).toContain(ruleStatic)
    expect(rows[2]).toContain('museums.pois · own schedule')
    expect(
      requestsTo('GET', '/orchestrator/bindings').at(-1)?.search.get('flow'),
    ).toBe('content')
  })

  it('writes the filters into the address and asks the engine what it can filter', async () => {
    const { wrapper, router } = await open(bindings)
    await fieldOf(wrapper, 'Applies to').setValue('rule')
    await settle(6)
    await wrapper
      .findAll('button[aria-pressed]')
      .find((item) => item.text() === 'Paused only')!
      .trigger('click')
    await settle(8)
    expect(router.currentRoute.value.query).toEqual({
      scope: 'rule',
      paused: '1',
    })
    const request = requestsTo('GET', '/orchestrator/bindings').at(-1)!
    expect(request.search.get('scope')).toBe('rule')
    expect(request.search.get('paused')).toBe('true')
    const rows = rowTexts(wrapper)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toContain(ruleStatic)
  })

  it('narrows to several flows in the browser and to one last status on the server', async () => {
    const { wrapper, router } = await open(
      `${bindings}?flow=content&flow=timeseries`,
    )
    expect(router.currentRoute.value.query.flow).toEqual([
      'content',
      'timeseries',
    ])
    expect(
      requestsTo('GET', '/orchestrator/bindings').at(-1)?.search.has('flow'),
    ).toBe(false)
    const flows = wrapper.findAll('tbody tr').map(flowOf)
    expect(flows.every((flow) => /content|timeseries/.test(flow))).toBe(true)
    expect(flows.some((flow) => /probe/.test(flow))).toBe(false)
    const failed = await open(`${bindings}?status=failed`)
    expect(
      requestsTo('GET', '/orchestrator/bindings')
        .at(-1)
        ?.search.get('lastStatus'),
    ).toBe('failed')
    expect(
      failed.wrapper
        .findAll('tbody tr')
        .every((row) => row.text().includes('Failed')),
    ).toBe(true)
  })

  it('searches the id, the flow and what the binding applies to', async () => {
    const { wrapper, router } = await open(bindings)
    await wrapper.find('input[type="text"]').setValue('museums')
    await afterDebounce()
    await settle(6)
    expect(router.currentRoute.value.query).toEqual({ q: 'museums' })
    const rows = rowTexts(wrapper)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toContain('museums.pois · own schedule')
  })

  it('offers an author new bindings, edits and deletes', async () => {
    const { wrapper } = await open(`${bindings}?flow=probe`)
    expect(wrapper.find(`a[href="${bindings}/new?flow=probe"]`).exists()).toBe(
      true,
    )
    const edit = wrapper.find(
      'a[aria-label="Edit binding probe · Every distribution"]',
    )
    expect(edit.attributes('href')).toBe(`${bindings}/rule.probe.any.any`)
    expect(
      wrapper
        .find('button[aria-label="Delete binding probe · Every distribution"]')
        .exists(),
    ).toBe(true)
  })

  it('deletes a binding after a confirmation', async () => {
    const { wrapper } = await open(`${bindings}?flow=probe`)
    const name = 'probe · sta-public-transport.netex · own schedule'
    await wrapper
      .find(`button[aria-label="Delete binding ${name}"]`)
      .trigger('click')
    await button(dialogOf(`Delete ${name}?`), 'Delete').trigger('click')
    await settle(8)
    expect(
      requestsTo(
        'DELETE',
        '/orchestrator/bindings/distribution.probe.sta-public-transport.netex',
      ),
    ).toHaveLength(1)
    const rows = rowTexts(wrapper)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toContain('Every distribution')
  })

  it('pauses the selected bindings with one reason, and resumes them', async () => {
    const { wrapper } = await open(`${bindings}?flow=probe`, operator)
    expect(bulkBar(wrapper).exists()).toBe(false)
    await boxOf(wrapper, 'Every distribution').setValue(true)
    await boxOf(wrapper, 'sta-public-transport.netex').setValue(true)
    expect(bulkBar(wrapper).text()).toContain('2 selected')
    await button(bulkBar(wrapper), 'Pause selected').trigger('click')
    const dialog = dialogOf('Pause 2 selected bindings?')
    await dialog.find('textarea').setValue('Upstream outage')
    await dialog.find('form').trigger('submit')
    await settle(10)
    expect(requestsTo('POST', '/orchestrator/bindings/pause')[0]?.body).toEqual(
      {
        bindingIds: [
          'rule.probe.any.any',
          'distribution.probe.sta-public-transport.netex',
        ],
        global: false,
        reason: 'Upstream outage',
      },
    )
    const rule = rowWith(wrapper, 'Every distribution')
    expect(rule.text()).toContain('Paused')
    expect(rule.text()).toContain('Upstream outage')
    expect(wrapper.text()).toContain('Paused 2 bindings.')
    expect(bulkBar(wrapper).exists()).toBe(false)

    await boxOf(wrapper, 'Every distribution').setValue(true)
    await button(bulkBar(wrapper), 'Resume selected').trigger('click')
    await button(dialogOf('Resume 1 selected binding?'), 'Resume').trigger(
      'click',
    )
    await settle(10)
    expect(
      requestsTo('POST', '/orchestrator/bindings/resume')[0]?.body,
    ).toEqual({ bindingIds: ['rule.probe.any.any'], global: false })
  })

  it('selects every binding on the page and none again', async () => {
    const { wrapper } = await open(bindings, operator)
    const all = wrapper
      .findAll('label')
      .find((item) => item.text() === 'Select all bindings on this page')!
      .find('input')
    await all.setValue(true)
    expect(bulkBar(wrapper).text()).toContain('7 selected')
    await rowWith(wrapper, 'Every distribution')
      .find('input[type="checkbox"]')
      .setValue(false)
    expect(bulkBar(wrapper).text()).toContain('6 selected')
    expect((all.element as HTMLInputElement).checked).toBe(false)
    await all.setValue(true)
    expect(bulkBar(wrapper).text()).toContain('7 selected')
    await all.setValue(false)
    expect(bulkBar(wrapper).exists()).toBe(false)
  })

  it('shows one page at a time and turns pages', async () => {
    const items = Array.from({ length: 30 }, (_, index) => ({
      id: `rule.probe.bulk-${String(index).padStart(2, '0')}.static`,
      scope: 'rule',
      flow: 'probe',
      match: {},
      params: {},
      schedule: null,
      enabled: true,
      version: 1,
      writtenBy: 'alice',
      writerKind: 'human',
      writtenAt: '2026-11-22T08:00:00Z',
      paused: null,
    }))
    server.use(
      http.get('*/orchestrator/bindings', () => HttpResponse.json(items)),
    )
    const { wrapper, router } = await open(`${bindings}?pagesize=20`)
    expect(rowTexts(wrapper)).toHaveLength(20)
    expect(pagerSummary(wrapper, 'above')).toBe('1–20 of 30')
    await pagerButton(wrapper, 'Next page').trigger('click')
    await settle(4)
    expect(rowTexts(wrapper)).toHaveLength(10)
    expect(pagerSummary(wrapper, 'below')).toBe('21–30 of 30')
    expect(router.currentRoute.value.query).toEqual({
      pagesize: '20',
      page: '2',
    })
  })

  it('keeps only the selected rows that are still on screen', async () => {
    const items = Array.from({ length: 30 }, (_, index) => ({
      id: `rule.probe.bulk-${String(index).padStart(2, '0')}.static`,
      scope: 'rule',
      flow: 'probe',
      match: {},
      params: {},
      schedule: null,
      enabled: true,
      version: 1,
      writtenBy: 'alice',
      writerKind: 'human',
      writtenAt: '2026-11-22T08:00:00Z',
      paused: null,
    }))
    server.use(
      http.get('*/orchestrator/bindings', () => HttpResponse.json(items)),
    )
    const { wrapper, router } = await open(bindings)
    const boxes = wrapper.findAll('tbody input[type="checkbox"]')
    await boxes.at(-1)!.setValue(true)
    expect(bulkBar(wrapper).exists()).toBe(true)
    await router.push(`${bindings}?pagesize=20`)
    await settle(4)
    expect(bulkBar(wrapper).exists()).toBe(false)
    await boxes.at(0)!.setValue(true)
    expect(bulkBar(wrapper).exists()).toBe(true)
    await pagerButton(wrapper, 'Next page').trigger('click')
    await settle(4)
    expect(bulkBar(wrapper).exists()).toBe(false)
  })

  it('shows an operator the pause controls but no edit, delete or per-row override', async () => {
    const { wrapper } = await open(`${bindings}?flow=probe`, operator)
    expect(wrapper.find(`a[href^="${bindings}/new"]`).exists()).toBe(false)
    expect(
      wrapper
        .find('a[aria-label="Open binding probe · Every distribution"]')
        .exists(),
    ).toBe(true)
    expect(wrapper.find('button[aria-label^="Delete binding"]').exists()).toBe(
      false,
    )
    expect(wrapper.text()).not.toContain('Override for a distribution')
    expect(boxOf(wrapper, 'Every distribution').exists()).toBe(true)
  })

  it('shows a viewer a read-only list without selection actions', async () => {
    const { wrapper } = await open(`${bindings}?flow=probe`, viewer)
    await boxOf(wrapper, 'Every distribution').setValue(true)
    expect(bulkBar(wrapper).exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Override for a distribution')
    expect(
      wrapper
        .find('button[role="switch"][aria-label="All pipelines active"]')
        .attributes('disabled'),
    ).toBeDefined()
  })
})
