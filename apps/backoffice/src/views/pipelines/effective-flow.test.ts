import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { server } from '../../../test/mocks/server.ts'
import {
  author,
  button,
  card,
  dialogOf,
  fieldOf,
  hasButton,
  hasDialog,
  operator,
  param,
  pauseSwitch,
  useBindingsHarness,
  valueOf,
  viewer,
} from '../../../test/bindings-support.ts'
import { holdRoles } from '../../../test/roles.ts'
import { settle } from '../../../test/support.ts'
import { engine } from '../../composables/use-engine.ts'

const { open, requestsTo } = useBindingsHarness()

const distributionPage = '/catalog/distributions/museums.pois'
const overridePath = '/orchestrator/bindings/rule.probe.any.any/override'

const changeDialog = (flow: string, what: 'settings' | 'schedule') =>
  dialogOf(`Change the ${what} of ${flow} for one distribution`)

async function submitChange(flow: string, what: 'settings' | 'schedule') {
  await changeDialog(flow, what).find('form').trigger('submit')
}

describe('distribution page: flows panel', { timeout: 20_000 }, () => {
  it('shows the flows the API resolved, with their revision, params and last run', async () => {
    const { wrapper } = await open(distributionPage)
    expect(
      requestsTo('GET', '/orchestrator/distributions/museums.pois/flows'),
    ).toHaveLength(1)
    const content = card(wrapper, 'content')
    expect(content.text()).toContain('Revision 6, pinned')
    expect(content.text()).toContain('every 6 hours')
    expect(content.text()).toContain('sources: ["GpsInfo","Geo","LatLon"]')
    expect(content.text()).toContain('pageSize: 100')
    expect(content.find('a[href^="/catalog/pipelines/runs/"]').exists()).toBe(
      true,
    )
    const links = content
      .findAll('a')
      .map((link) => decodeURIComponent(link.attributes('href') ?? ''))
    expect(links).toContain(
      '/catalog/pipelines/bindings/distribution.content.museums.pois',
    )
    expect(links).toContain(
      '/catalog/pipelines/bindings/rule.content.opendatahub-content.static',
    )
    const probe = card(wrapper, 'probe')
    expect(probe.text()).toContain('Revision 2, active')
    expect(probe.text()).toContain('every 15 minutes')
  })

  it('shows the script revisions a run started now would use', async () => {
    const { wrapper } = await open(distributionPage)
    const scripts = card(wrapper, 'content').find(
      '[data-testid="script-revisions"]',
    )
    expect(scripts.text()).toContain('content.geometry')
    expect(scripts.text()).toContain('r3')
    expect(
      scripts
        .find('a[href="/catalog/pipelines/scripts/content.geometry"]')
        .exists(),
    ).toBe(true)
  })

  it('names the binding that holds a flow of the distribution', async () => {
    const { wrapper } = await open(distributionPage)
    expect(card(wrapper, 'content').text()).toContain(
      'Held by the pause on Every distribution (Open Data Hub content, Static)',
    )
    expect(card(wrapper, 'probe').text()).not.toContain('Held by')
    const toggle = pauseSwitch(wrapper, 'content')
    expect(toggle.attributes('aria-checked')).toBe('false')
    expect(toggle.attributes('title')).toContain('Bindings tab')
  })

  it('lets an operator pause one flow through an override and resume it', async () => {
    const { wrapper } = await open(distributionPage, operator)
    await pauseSwitch(wrapper, 'probe').trigger('click')
    const dialog = dialogOf('Pause probe for museums.pois?')
    await dialog.find('textarea').setValue('Host migration')
    await dialog.find('form').trigger('submit')
    await settle(10)
    expect(requestsTo('POST', overridePath)[0]?.body).toEqual({
      distributionId: 'museums.pois',
    })
    expect(requestsTo('POST', '/orchestrator/bindings/pause')[0]?.body).toEqual(
      {
        bindingIds: ['distribution.probe.museums.pois'],
        global: false,
        reason: 'Host migration',
      },
    )
    expect(pauseSwitch(wrapper, 'probe').attributes('aria-checked')).toBe(
      'false',
    )
    expect(card(wrapper, 'probe').text()).toContain(
      'Held by the pause on museums.pois · own schedule',
    )

    await pauseSwitch(wrapper, 'probe').trigger('click')
    await button(dialogOf('Resume probe for museums.pois?'), 'Resume').trigger(
      'click',
    )
    await settle(10)
    expect(
      requestsTo('POST', '/orchestrator/bindings/resume')[0]?.body,
    ).toEqual({
      bindingIds: ['distribution.probe.museums.pois'],
      global: false,
    })
    expect(pauseSwitch(wrapper, 'probe').attributes('aria-checked')).toBe(
      'true',
    )
  })

  it('does not save the distribution when a dialog in the panel is submitted', async () => {
    const { wrapper } = await open(distributionPage, operator)
    await pauseSwitch(wrapper, 'probe').trigger('click')
    dialogOf('Pause probe for museums.pois?')
      .find('form')
      .element.dispatchEvent(new Event('submit'))
    await settle(10)
    expect(requestsTo('PUT', '/v1/distributions/museums.pois')).toHaveLength(0)
    expect(requestsTo('POST', '/orchestrator/bindings/pause')).toHaveLength(1)
  })

  it('runs a flow now and forces it through a pause', async () => {
    const { wrapper } = await open(distributionPage, operator)
    await button(card(wrapper, 'content'), 'Run now').trigger('click')
    await settle(8)
    expect(requestsTo('POST', '/orchestrator/flow-runs')[0]?.body).toEqual({
      flow: 'content',
      distributionId: 'museums.pois',
      force: true,
    })
    expect(card(wrapper, 'content').text()).toContain('Run of content queued.')
  })

  it('says a deactivated flow is inactive and offers no run for it', async () => {
    holdRoles(author)
    await engine.POST('/orchestrator/flows/{flow}/deactivate', {
      params: { path: { flow: 'probe' } },
      body: { message: 'Source moving' },
    })
    const { wrapper } = await open(distributionPage)
    const probe = card(wrapper, 'probe')
    expect(probe.text()).toContain('Inactive')
    expect(probe.find('[data-testid="flow-inactive"]').text()).toContain(
      'probe is inactive, so nothing runs for this distribution.',
    )
    expect(
      probe.find('button[aria-label="Run now: probe"]').attributes('disabled'),
    ).toBeDefined()
    expect(
      card(wrapper, 'content').find('[data-testid="flow-inactive"]').exists(),
    ).toBe(false)
  })

  it('shows why a flow is inert and offers no run for it', async () => {
    server.use(
      http.get('*/orchestrator/distributions/museums.pois/flows', () =>
        HttpResponse.json({
          distributionId: 'museums.pois',
          standard: 'opendatahub-content',
          nature: 'static',
          lifecycle: 'supported',
          flows: [
            {
              flow: 'gtfs',
              pinned: false,
              params: {},
              bindingIds: ['distribution.gtfs.museums.pois'],
              error: 'param feedUrl is not declared by revision 3',
            },
          ],
        }),
      ),
    )
    const { wrapper } = await open(distributionPage, operator)
    const gtfs = card(wrapper, 'gtfs')
    expect(gtfs.find('[role="alert"]').text()).toBe(
      'Nothing runs for this distribution: param feedUrl is not declared by revision 3',
    )
    expect(gtfs.text()).toContain('No revision to run')
    expect(gtfs.text()).not.toContain('Revision undefined')
    expect(button(gtfs, 'Run now').attributes('disabled')).toBeDefined()
  })

  it('shows a refused run', async () => {
    server.use(
      http.post('*/orchestrator/flow-runs', () =>
        HttpResponse.json(
          { title: 'Conflict', status: 409, detail: 'a run is already active' },
          { status: 409 },
        ),
      ),
    )
    const { wrapper } = await open(distributionPage, operator)
    await button(card(wrapper, 'probe'), 'Run now').trigger('click')
    await settle(8)
    expect(card(wrapper, 'probe').find('[role="alert"]').text()).toBe(
      'a run is already active',
    )
  })

  it('lets an author change settings from a form generated from the typed settings', async () => {
    const { wrapper } = await open(distributionPage)
    await button(card(wrapper, 'content'), 'Change settings…').trigger('click')
    await settle(8)
    const dialog = changeDialog('content', 'settings')
    const pageSize = param(dialog, 'pageSize')
    expect(pageSize.find('input[type="number"]').attributes('disabled')).toBe(
      '',
    )
    await pageSize.find('input[type="checkbox"]').setValue(true)
    await pageSize.find('input[type="number"]').setValue('50')
    const language = param(dialog, 'language')
    await language.find('input[type="checkbox"]').setValue(true)
    await language.find('select').setValue('it')
    expect(valueOf(param(dialog, 'sources').find('textarea'))).toBe(
      'GpsInfo\nGeo\nLatLon',
    )
    await submitChange('content', 'settings')
    await settle(8)
    const put = requestsTo(
      'PUT',
      '/orchestrator/bindings/distribution.content.museums.pois',
    )
    expect(put).toHaveLength(1)
    expect(put[0]?.body).toEqual({
      scope: 'distribution',
      flow: 'content',
      distributionId: 'museums.pois',
      params: {
        sources: ['GpsInfo', 'Geo', 'LatLon'],
        pageSize: 50,
        language: 'it',
      },
      schedule: { everySeconds: 21_600 },
      pinnedRevision: 6,
      scriptPins: { 'content.geometry': 3 },
      enabled: true,
      version: 3,
    })
    expect(card(wrapper, 'content').text()).toContain(
      'Changed the settings of content for museums.pois.',
    )
    expect(card(wrapper, 'content').text()).toContain('pageSize: 50')
  })

  it('refuses an invalid setting before sending anything', async () => {
    const { wrapper } = await open(distributionPage)
    await button(card(wrapper, 'content'), 'Change settings…').trigger('click')
    await settle(8)
    const pageSize = param(changeDialog('content', 'settings'), 'pageSize')
    await pageSize.find('input[type="checkbox"]').setValue(true)
    await pageSize.find('input[type="number"]').setValue('')
    await submitChange('content', 'settings')
    await settle(4)
    expect(pageSize.text()).toContain('Enter a number.')
    expect(requestsTo('PUT', /bindings/)).toHaveLength(0)
  })

  it('gives the distribution its own binding when an author changes the schedule of a flow that has none', async () => {
    const { wrapper } = await open(distributionPage)
    await button(card(wrapper, 'probe'), 'Change schedule…').trigger('click')
    await settle(8)
    const dialog = changeDialog('probe', 'schedule')
    expect(dialog.text()).toContain('gets a schedule and settings of its own')
    await fieldOf(dialog, 'Every').setValue('1')
    await fieldOf(dialog, 'Unit').setValue('hours')
    await submitChange('probe', 'schedule')
    await settle(10)
    expect(requestsTo('POST', overridePath)[0]?.body).toEqual({
      distributionId: 'museums.pois',
    })
    expect(
      requestsTo(
        'PUT',
        '/orchestrator/bindings/distribution.probe.museums.pois/schedule',
      )[0]?.body,
    ).toEqual({ schedule: { everySeconds: 3600 }, version: 1 })
    expect(card(wrapper, 'probe').text()).toContain('every hour')
  })

  it('pins a revision', async () => {
    const { wrapper } = await open(distributionPage)
    await button(card(wrapper, 'content'), 'Change settings…').trigger('click')
    await settle(8)
    const dialog = changeDialog('content', 'settings')
    expect(fieldOf(dialog, 'Revision').findAll('option')).toHaveLength(4)
    await fieldOf(dialog, 'Revision').setValue('')
    await settle(6)
    await submitChange('content', 'settings')
    await settle(8)
    const put = requestsTo(
      'PUT',
      '/orchestrator/bindings/distribution.content.museums.pois',
    )
    expect(put[0]?.body).not.toHaveProperty('pinnedRevision')
    expect(card(wrapper, 'content').text()).toContain('Revision 7, active')
  })

  it('keeps the settings of a distribution while the settings of the flow load', async () => {
    server.use(
      http.get('*/orchestrator/flows/:flow/revisions/:revision', async () => {
        await delay('infinite')
        return HttpResponse.json({})
      }),
    )
    const { wrapper } = await open(distributionPage)
    await button(card(wrapper, 'content'), 'Change settings…').trigger('click')
    await settle(6)
    const dialog = changeDialog('content', 'settings')
    expect(button(dialog, 'Save').attributes('disabled')).toBeDefined()
    await submitChange('content', 'settings')
    await settle(4)
    expect(requestsTo('PUT', /bindings/)).toHaveLength(0)
  })

  it('does not offer to change a flow until what applies to the distribution is known', async () => {
    server.use(
      http.get('*/orchestrator/bindings', async () => {
        await delay('infinite')
        return HttpResponse.json({})
      }),
    )
    const { wrapper } = await open(distributionPage)
    const content = card(wrapper, 'content')
    expect(content.find('[data-testid="overrides-pending"]').exists()).toBe(
      true,
    )
    for (const name of ['Change schedule…', 'Change settings…', 'Disable'])
      expect(button(content, name).attributes('disabled'), name).toBeDefined()
  })

  it('lets an operator change the schedule of a distribution, and no more', async () => {
    const { wrapper } = await open(distributionPage, operator)
    const content = card(wrapper, 'content')
    expect(hasButton(content, 'Disable')).toBe(false)
    expect(hasButton(content, 'Change settings')).toBe(false)
    await button(content, 'Change schedule…').trigger('click')
    await settle(4)
    const dialog = changeDialog('content', 'schedule')
    expect(dialog.find('[data-param]').exists()).toBe(false)
    expect(
      fieldOf(dialog, 'Schedule')
        .findAll('option')
        .map((option) => option.element.value),
    ).toEqual(['every', 'manual'])
    await fieldOf(dialog, 'Schedule').setValue('manual')
    await submitChange('content', 'schedule')
    await settle(8)
    expect(
      requestsTo(
        'PUT',
        '/orchestrator/bindings/distribution.content.museums.pois/schedule',
      )[0]?.body,
    ).toEqual({ schedule: null, version: 3 })
    expect(card(wrapper, 'content').text()).toContain('Manual only')
  })

  it('gives a flow without a binding of its own one when an operator changes its schedule', async () => {
    const { wrapper } = await open(distributionPage, operator)
    await button(card(wrapper, 'probe'), 'Change schedule…').trigger('click')
    await settle(6)
    const dialog = changeDialog('probe', 'schedule')
    expect(dialog.text()).toContain('gets a schedule and settings of its own')
    await fieldOf(dialog, 'Every').setValue('1')
    await fieldOf(dialog, 'Unit').setValue('hours')
    await submitChange('probe', 'schedule')
    await settle(10)
    expect(requestsTo('POST', overridePath)[0]?.body).toEqual({
      distributionId: 'museums.pois',
    })
    expect(
      requestsTo(
        'PUT',
        '/orchestrator/bindings/distribution.probe.museums.pois/schedule',
      )[0]?.body,
    ).toEqual({ schedule: { everySeconds: 3600 }, version: 1 })
    expect(requestsTo('POST', '/orchestrator/bindings')).toHaveLength(0)
  })

  it('disables a flow for the distribution and enables it again', async () => {
    const { wrapper } = await open(distributionPage)
    await button(card(wrapper, 'probe'), 'Disable flow probe').trigger('click')
    await button(
      dialogOf('Disable probe for this distribution?'),
      'Disable',
    ).trigger('click')
    await settle(8)
    expect(requestsTo('POST', '/orchestrator/bindings')[0]?.body).toMatchObject(
      { scope: 'distribution', flow: 'probe', enabled: false },
    )
    expect(wrapper.find('article[data-flow="probe"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Disabled for this distribution')
    expect(hasDialog('Disable probe for this distribution?')).toBe(false)

    await button(wrapper, 'Enable flow probe').trigger('click')
    await settle(8)
    expect(wrapper.find('article[data-flow="probe"]').exists()).toBe(true)
  })

  it('adds a flow no rule matches, as an override', async () => {
    const { wrapper } = await open(distributionPage)
    expect(wrapper.find('article[data-flow="timeseries"]').exists()).toBe(false)
    await fieldOf(wrapper, 'Add a flow to this distribution').setValue(
      'timeseries',
    )
    await button(wrapper, 'Add flow').trigger('click')
    await settle(8)
    expect(requestsTo('POST', '/orchestrator/bindings')[0]?.body).toEqual({
      scope: 'distribution',
      flow: 'timeseries',
      distributionId: 'museums.pois',
      params: {},
      schedule: { everySeconds: 86_400 },
      enabled: true,
    })
    expect(wrapper.find('article[data-flow="timeseries"]').exists()).toBe(true)
  })

  it('lists the recent runs with links to their detail', async () => {
    const { wrapper } = await open(distributionPage)
    const runs = requestsTo('GET', '/orchestrator/flow-runs')[0]!
    expect(runs.search.get('distributionId')).toBe('museums.pois')
    const table = wrapper
      .findAll('table')
      .find((item) =>
        item.text().includes('Recent flow runs of this distribution'),
      )!
    expect(table.findAll('tbody tr').length).toBeGreaterThan(0)
    expect(table.find('a[href^="/catalog/pipelines/runs/"]').exists()).toBe(
      true,
    )
  })

  it('hides every control from a viewer', async () => {
    const { wrapper } = await open(distributionPage, viewer)
    expect(card(wrapper, 'content').exists()).toBe(true)
    const engineFlows = wrapper.find('#engine-flows')
    for (const name of [
      'Run now',
      'Change schedule',
      'Change settings',
      'Disable',
      'Add flow',
      'Enable flow',
    ])
      expect(hasButton(engineFlows, name), name).toBe(false)
    expect(pauseSwitch(wrapper, 'probe').attributes('disabled')).toBeDefined()
  })

  it('shows nothing of the engine to a session without an engine role', async () => {
    const { wrapper } = await open(distributionPage, ['catalog-editor'])
    expect(wrapper.find('#engine-flows').exists()).toBe(false)
    expect(
      requestsTo('GET', /distributions\/museums.pois\/flows/),
    ).toHaveLength(0)
  })

  it('says a retired distribution runs nothing', async () => {
    server.use(
      http.get('*/orchestrator/distributions/:id/flows', () =>
        HttpResponse.json({
          distributionId: 'museums.pois',
          standard: 'opendatahub-content',
          nature: 'static',
          lifecycle: 'retired',
          flows: [],
        }),
      ),
    )
    const { wrapper } = await open(distributionPage)
    expect(wrapper.text()).toContain('A retired distribution runs nothing.')
  })

  it('answers a 403 with the engine message', async () => {
    server.use(
      http.get('*/orchestrator/distributions/:id/flows', () =>
        HttpResponse.json(
          { title: 'Forbidden', status: 403, detail: 'this needs a role' },
          { status: 403 },
        ),
      ),
    )
    const { wrapper } = await open(distributionPage)
    expect(wrapper.find('#engine-flows').text()).toContain('this needs a role')
  })
})
