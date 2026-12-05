import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { server } from '../../../test/mocks/server.ts'
import {
  button,
  checkedOf,
  choice,
  choices,
  dialogOf,
  fieldOf,
  hasButton,
  isChosen,
  operator,
  param,
  useBindingsHarness,
  valueOf,
} from '../../../test/bindings-support.ts'
import {
  enterText,
  listedRows,
  pickRow,
  typeInto,
} from '@opendatahub/catalog-ui/testing/search-select'
import { typingPause } from '../../composables/use-debounced.ts'
import { settle } from '../../../test/support.ts'

const { open, requestsTo } = useBindingsHarness()

const bindings = '/catalog/pipelines/bindings'
const overridePath = `${bindings}/dataset.content.museums.pois`
const overrideApi = '/orchestrator/bindings/dataset.content.museums.pois'

const pins = '[data-script-pin="content.geometry"]'

describe('binding editor', { timeout: 20_000 }, () => {
  it('loads a binding with its params form, history and provenance', async () => {
    const { wrapper } = await open(overridePath)
    expect(wrapper.find('h1').text()).toBe(
      'content · museums.pois · own schedule',
    )
    expect(wrapper.text()).toContain('museums.pois · own schedule')
    expect(valueOf(fieldOf(wrapper, 'Schedule'))).toBe('every')
    expect(valueOf(fieldOf(wrapper, 'Every'))).toBe('6')
    expect(valueOf(fieldOf(wrapper, 'Unit'))).toBe('hours')
    expect(valueOf(fieldOf(wrapper, 'Revision'))).toBe('6')
    expect(
      checkedOf(param(wrapper, 'sources').find('input[type="checkbox"]')),
    ).toBe(true)
    expect(
      checkedOf(param(wrapper, 'pageSize').find('input[type="checkbox"]')),
    ).toBe(false)
    expect(wrapper.text()).not.toContain('Specificity')
    expect(wrapper.find('#history-heading').exists()).toBe(true)
  })

  it('replaces the binding at the version it was read at', async () => {
    const { wrapper } = await open(overridePath)
    await fieldOf(wrapper, 'Every').setValue('1')
    await fieldOf(wrapper, 'Unit').setValue('days')
    await wrapper.find('form').trigger('submit')
    await settle(8)
    expect(requestsTo('PUT', overrideApi)[0]?.body).toMatchObject({
      scope: 'dataset',
      flow: 'content',
      schedule: { everySeconds: 86_400 },
      pinnedRevision: 6,
      version: 3,
    })
    expect(wrapper.text()).toContain('Saved, now at version 4.')
    expect(wrapper.find('#history-heading + * li').exists()).toBe(true)
  })

  it('shows the script pins of the binding next to the scripts of its flow revision', async () => {
    const { wrapper } = await open(overridePath)
    const section = wrapper.find('[data-testid="script-pins"]')
    const row = section.find(pins)
    expect(row.exists()).toBe(true)
    expect(valueOf(row.find('select'))).toBe('3')
    expect(row.text()).toContain('Run by geometry')
    expect(
      row.findAll('option').map((option) => option.attributes('value')),
    ).toEqual(['', '4', '3', '2', '1'])
  })

  it('pins a script revision, keeps the other pins and drops one set back to the active revision', async () => {
    const { wrapper } = await open(overridePath)
    await wrapper.find(`${pins} select`).setValue('2')
    await wrapper.find('form').trigger('submit')
    await settle(8)
    const put = () => requestsTo('PUT', overrideApi)
    expect(put()[0]?.body).toMatchObject({
      scriptPins: { 'content.geometry': 2 },
      pinnedRevision: 6,
    })
    await wrapper.find(`${pins} select`).setValue('')
    await wrapper.find('form').trigger('submit')
    await settle(8)
    expect(put().at(-1)?.body).not.toHaveProperty('scriptPins')
  })

  it('shows a version conflict without losing the form', async () => {
    server.use(
      http.put('*/orchestrator/bindings/:id', () =>
        HttpResponse.json(
          { title: 'Conflict', status: 409, detail: 'binding is at version 5' },
          { status: 409 },
        ),
      ),
    )
    const { wrapper } = await open(overridePath)
    await fieldOf(wrapper, 'Schedule').setValue('manual')
    await wrapper.find('form').trigger('submit')
    await settle(8)
    expect(wrapper.find('[role="alert"]').text()).toBe(
      'binding is at version 5',
    )
    expect(valueOf(fieldOf(wrapper, 'Schedule'))).toBe('manual')
  })

  it('shows what the server refused', async () => {
    const { wrapper } = await open(overridePath)
    server.use(
      http.put('*/orchestrator/bindings/:id', () =>
        HttpResponse.json(
          { title: 'Invalid', status: 422, detail: 'param x is not declared' },
          { status: 422 },
        ),
      ),
    )
    await wrapper.find('form').trigger('submit')
    await settle(8)
    expect(wrapper.find('[role="alert"]').text()).toBe(
      'param x is not declared',
    )
  })

  it('does not save while the parameters of the flow are loading', async () => {
    server.use(
      http.get('*/orchestrator/flows/:flow/revisions/:revision', async () => {
        await delay('infinite')
        return HttpResponse.json({})
      }),
    )
    const { wrapper } = await open(overridePath)
    expect(wrapper.text()).toContain('Loading the parameters')
    expect(button(wrapper, 'Save binding').attributes('disabled')).toBeDefined()
    await wrapper.find('form').trigger('submit')
    await settle(4)
    expect(requestsTo('PUT', /bindings/)).toHaveLength(0)
    expect(wrapper.find('[role="alert"]').text()).toContain(
      'Wait for the parameters',
    )
  })

  it('does not save, and so does not drop the parameters, when the flow cannot be read', async () => {
    server.use(
      http.get('*/orchestrator/flows/:flow/revisions/:revision', () =>
        HttpResponse.json(
          { title: 'Not found', status: 404, detail: 'no such revision' },
          { status: 404 },
        ),
      ),
    )
    const { wrapper } = await open(overridePath)
    expect(wrapper.text()).toContain('no such revision')
    expect(button(wrapper, 'Save binding').attributes('disabled')).toBeDefined()
    expect(button(wrapper, 'Load the parameters again')).toBeDefined()
    await wrapper.find('form').trigger('submit')
    await settle(4)
    expect(requestsTo('PUT', /bindings/)).toHaveLength(0)
  })

  it('offers every revision of the flow to pin, without a pager', async () => {
    const page = (from: number, to: number, pagenumber: number) => ({
      items: Array.from({ length: from - to + 1 }, (_, index) => ({
        flow: 'content',
        revision: from - index,
        active: from - index === 7,
        message: `change ${from - index}`,
        author: 'alice',
        createdAt: '2026-11-01T10:00:00Z',
      })),
      total: 30,
      totalPages: 2,
      pagenumber,
      pagesize: 5,
    })
    server.use(
      http.get('*/orchestrator/flows/:flow/revisions', ({ request }) =>
        HttpResponse.json(
          new URL(request.url).searchParams.get('pagenumber') === '2'
            ? page(25, 1, 2)
            : page(30, 26, 1),
        ),
      ),
    )
    const { wrapper } = await open(overridePath)
    expect(fieldOf(wrapper, 'Revision').findAll('option')).toHaveLength(31)
    expect(valueOf(fieldOf(wrapper, 'Revision'))).toBe('6')
    expect(wrapper.find('nav[aria-label^="Pagination"]').exists()).toBe(false)
    const asked = requestsTo('GET', /flows\/content\/revisions$/)
    expect(asked.some((item) => item.search.get('pagesize') === '200')).toBe(
      true,
    )
  })

  it('creates a rule that matches a standard and a nature', async () => {
    const { wrapper, router } = await open(`${bindings}/new`)
    expect(wrapper.find('h1').text()).toBe('New binding')
    await fieldOf(wrapper, 'Flow').setValue('timeseries')
    await fieldOf(wrapper, 'Standard').setValue('opendatahub-timeseries')
    await fieldOf(wrapper, 'Nature').setValue('static')
    await fieldOf(wrapper, 'Every').setValue('15')
    await fieldOf(wrapper, 'Unit').setValue('minutes')
    await settle(6)
    await wrapper.find('form').trigger('submit')
    await settle(8)
    expect(requestsTo('POST', '/orchestrator/bindings')[0]?.body).toEqual({
      scope: 'rule',
      flow: 'timeseries',
      match: { standard: 'opendatahub-timeseries', nature: 'static' },
      params: {},
      schedule: { everySeconds: 900 },
      enabled: true,
    })
    expect(router.currentRoute.value.path).toBe(
      `${bindings}/rule.timeseries.opendatahub-timeseries.static`,
    )
  })

  it('prefills a fork from the rule it came from', async () => {
    const { wrapper } = await open(`${bindings}/new?scope=dataset&flow=probe`)
    expect(isChosen(choice(wrapper, 'One dataset'))).toBe(true)
    expect(valueOf(fieldOf(wrapper, 'Flow'))).toBe('probe')
    expect(wrapper.text()).toContain('timeoutSeconds')
    await enterText(fieldOf(wrapper, 'Dataset'), 'museums.pois')
    const timeout = param(wrapper, 'timeoutSeconds')
    await timeout.find('input[type="checkbox"]').setValue(true)
    await timeout.find('input[type="number"]').setValue('5')
    await wrapper.find('form').trigger('submit')
    await settle(8)
    expect(requestsTo('POST', '/orchestrator/bindings')[0]?.body).toMatchObject(
      {
        scope: 'dataset',
        flow: 'probe',
        datasetId: 'museums.pois',
        params: { timeoutSeconds: 5 },
        schedule: { everySeconds: 86_400 },
      },
    )
  })

  it('asks which datasets a new binding is for, in words', async () => {
    const { wrapper } = await open(`${bindings}/new?flow=probe`)
    expect(isChosen(choice(wrapper, 'All matching datasets'))).toBe(true)
    expect(wrapper.text()).not.toMatch(/override|scope/i)
    await fieldOf(wrapper, 'Standard').setValue('gtfs')
    await fieldOf(wrapper, 'Nature').setValue('static')
    await wrapper.find('form').trigger('submit')
    await settle(8)
    expect(requestsTo('POST', '/orchestrator/bindings')[0]?.body).toMatchObject(
      {
        scope: 'rule',
        flow: 'probe',
        match: { standard: 'gtfs', nature: 'static' },
      },
    )
  })

  it('names one dataset for a binding of its own, from the known ones', async () => {
    const { wrapper } = await open(`${bindings}/new?flow=probe`)
    await choice(wrapper, 'One dataset').trigger('click')
    expect(wrapper.find('[data-testid="match-fields"]').exists()).toBe(false)
    await enterText(fieldOf(wrapper, 'Dataset'), 'bike-sharing.merano')
    await wrapper.find('form').trigger('submit')
    await settle(8)
    expect(requestsTo('POST', '/orchestrator/bindings')[0]?.body).toMatchObject(
      {
        scope: 'dataset',
        flow: 'probe',
        datasetId: 'bike-sharing.merano',
      },
    )
  })

  it('names one collection for a binding of its own, narrowed by standard and nature', async () => {
    const { wrapper, router } = await open(`${bindings}/new?flow=probe`)
    expect(choices(wrapper)).toEqual([
      'All matching datasets',
      'One collection',
      'One dataset',
    ])
    await choice(wrapper, 'One collection').trigger('click')
    expect(wrapper.find('[data-testid="match-fields"]').exists()).toBe(true)
    expect(wrapper.text()).not.toMatch(/override|scope/i)
    await enterText(fieldOf(wrapper, 'Collection'), 'bike-sharing')
    await fieldOf(wrapper, 'Standard').setValue('gbfs')
    await fieldOf(wrapper, 'Every').setValue('5')
    await fieldOf(wrapper, 'Unit').setValue('minutes')
    await settle(4)
    await wrapper.find('form').trigger('submit')
    await settle(8)
    expect(requestsTo('POST', '/orchestrator/bindings')[0]?.body).toEqual({
      scope: 'collection',
      flow: 'probe',
      collectionId: 'bike-sharing',
      match: { standard: 'gbfs' },
      params: {},
      schedule: { everySeconds: 300 },
      enabled: true,
    })
    expect(router.currentRoute.value.path).toBe(
      `${bindings}/collection.probe.bike-sharing.gbfs.any`,
    )
    expect(wrapper.find('h1').text()).toBe(
      'probe · bike-sharing · GBFS only · own schedule',
    )
  })

  it('asks the catalog for the collections that match what is typed, and keeps the chosen one', async () => {
    const { wrapper } = await open(`${bindings}/new?flow=probe`)
    await choice(wrapper, 'One collection').trigger('click')
    const field = fieldOf(wrapper, 'Collection')
    await typeInto(field, 'bike')
    await new Promise((resolve) => setTimeout(resolve, typingPause + 50))
    await settle(6)
    const rows = listedRows()
    expect(rows.some((row) => row.startsWith('bike-sharing'))).toBe(true)
    expect(rows.some((row) => row.startsWith('museums'))).toBe(false)
    await pickRow('bike-sharing')
    expect((field.element as HTMLInputElement).value).toBe('bike-sharing')
  })

  it('offers a flow of collections one collection as well as every collection', async () => {
    const { wrapper } = await open(
      `${bindings}/new?scope=collection&flow=timeseries`,
    )
    expect(isChosen(choice(wrapper, 'One collection'))).toBe(true)
    expect(valueOf(fieldOf(wrapper, 'Flow'))).toBe('timeseries')
  })

  it('asks for the collection before sending', async () => {
    const { wrapper } = await open(
      `${bindings}/new?flow=probe&scope=collection`,
    )
    await wrapper.find('form').trigger('submit')
    await settle(2)
    expect(wrapper.find('[role="alert"]').text()).toContain(
      'Enter the collection',
    )
    expect(requestsTo('POST', '/orchestrator/bindings')).toHaveLength(0)
  })

  it('shows what the engine refuses for a collection it does not know', async () => {
    const { wrapper } = await open(
      `${bindings}/new?flow=probe&scope=collection`,
    )
    await enterText(fieldOf(wrapper, 'Collection'), 'ghost')
    await wrapper.find('form').trigger('submit')
    await settle(8)
    expect(wrapper.find('[role="alert"]').text()).toContain(
      'collection ghost not found',
    )
  })

  it('starts from the settings of another binding of the flow', async () => {
    const { wrapper } = await open(`${bindings}/new?flow=content`)
    const start = fieldOf(wrapper, 'Start from the settings of')
    expect(
      start
        .findAll('option')
        .map((option) => option.text())
        .slice(0, 3),
    ).toEqual([
      "Nothing, use the flow's own settings",
      'Every dataset (Content)',
      'Every dataset (Content, Static)',
    ])
    await start.setValue('dataset.content.museums.pois')
    await settle(4)
    expect(valueOf(fieldOf(wrapper, 'Every'))).toBe('6')
    expect(valueOf(fieldOf(wrapper, 'Unit'))).toBe('hours')
    expect(valueOf(fieldOf(wrapper, 'Revision'))).toBe('6')
    await choice(wrapper, 'One dataset').trigger('click')
    await enterText(fieldOf(wrapper, 'Dataset'), 'museums.other')
    await wrapper.find('form').trigger('submit')
    await settle(8)
    expect(requestsTo('POST', '/orchestrator/bindings')[0]?.body).toMatchObject(
      {
        scope: 'dataset',
        flow: 'content',
        datasetId: 'museums.other',
        schedule: { everySeconds: 21_600 },
        pinnedRevision: 6,
      },
    )
  })

  it('does not ask a flow of collections which datasets it is for', async () => {
    const { wrapper } = await open(`${bindings}/new?flow=projection`)
    expect(wrapper.text()).toContain('Every collection')
    expect(wrapper.find('[role="radio"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Standard')
  })

  it('asks for a flow and a dataset before sending', async () => {
    const { wrapper } = await open(`${bindings}/new`)
    await wrapper.find('form').trigger('submit')
    await settle(2)
    expect(wrapper.find('[role="alert"]').text()).toBe('Choose a flow.')
    await fieldOf(wrapper, 'Flow').setValue('probe')
    await settle(4)
    await choice(wrapper, 'One dataset').trigger('click')
    await wrapper.find('form').trigger('submit')
    await settle(2)
    expect(wrapper.find('[role="alert"]').text()).toContain('Enter the dataset')
    expect(requestsTo('POST', '/orchestrator/bindings')).toHaveLength(0)
  })

  it('deletes a binding after a confirmation', async () => {
    const { wrapper, router } = await open(overridePath)
    await button(wrapper, 'Delete binding').trigger('click')
    await button(
      dialogOf('Delete content · museums.pois · own schedule?'),
      'Delete',
    ).trigger('click')
    await settle(8)
    expect(requestsTo('DELETE', overrideApi)).toHaveLength(1)
    await vi.waitFor(() =>
      expect(router.currentRoute.value.path).toBe(bindings),
    )
  })

  it('is read-only for an operator', async () => {
    const { wrapper } = await open(overridePath, operator)
    expect(wrapper.find('h1').text()).toBe(
      'content · museums.pois · own schedule',
    )
    expect(hasButton(wrapper, 'Save binding')).toBe(false)
    expect(hasButton(wrapper, 'Delete binding')).toBe(false)
    expect(
      wrapper
        .findAll('form fieldset')
        .every((item) => item.attributes('disabled') === ''),
    ).toBe(true)
  })

  it('refuses to start a new binding for an operator', async () => {
    const { wrapper } = await open(`${bindings}/new`, operator)
    expect(wrapper.text()).toContain('pipeline-author')
    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('says so when the binding does not exist', async () => {
    const { wrapper } = await open(`${bindings}/rule.nope.any.any`)
    expect(wrapper.text()).toContain('binding rule.nope.any.any not found')
  })
})
