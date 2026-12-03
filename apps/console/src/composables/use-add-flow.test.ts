import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import {
  carsharingHash,
  descriptor,
  storeApi,
  storeCdn,
} from '../../test/store.ts'
import { serialize } from '../dashboard/document.ts'
import { manifestById, storeWidgetManifest } from '../dashboard/manifests.ts'
import { widgetOf } from '../dashboard/store-api.ts'
import type { PlacedWidget } from '../dashboard/types.ts'
import { useAddFlow } from './use-add-flow.ts'
import { useDashboard } from './use-dashboard.ts'

const cell = (x: number, y: number, w: number, h: number) => ({ x, y, w, h })
const tokens = (id: string, at: ReturnType<typeof cell>): PlacedWidget => ({
  id,
  type: 'console.tokens',
  options: {},
  layout: { lg: at, md: cell(0, at.y, 3, at.h), xs: cell(0, at.y, 1, at.h) },
})

async function setup(
  widgets: PlacedWidget[] = [tokens('a', cell(0, 0, 8, 4))],
) {
  const iam = {
    getData: vi.fn(async () => ({
      data: JSON.parse(JSON.stringify(serialize(widgets, []))),
      version: '"1"',
    })),
    putData: vi.fn(),
  }
  const dash = useDashboard({ iam, defaults: () => [] })
  await dash.load()
  const flow = useAddFlow(dash, () => ({ title: 'Starter' }))
  return { dash, flow }
}

const chart = () => manifestById('odh-timeseries-chart')!
const link = () => manifestById('console.link')!

describe('the add flow', () => {
  it('opens in edit mode and puts a chosen widget into the dashboard at once', async () => {
    const { dash, flow } = await setup()
    flow.start()
    expect(dash.editing).toBe(true)
    const id = flow.choose(chart())!
    expect(dash.widgets.map((w) => w.id)).toContain(id)
    expect(flow.pending?.id).toBe(id)
    expect(flow.cell).toEqual(cell(0, 4, 6, 5))
  })

  it('places the widget at the free area it was opened for, fitted into it', async () => {
    const { flow } = await setup()
    flow.start(cell(8, 0, 4, 2))
    flow.choose(manifestById('console.text')!)
    expect(flow.cell).toEqual(cell(8, 0, 4, 2))
  })

  it('shows option changes, size and nudges in the dashboard while pending', async () => {
    const { dash, flow } = await setup()
    flow.start()
    const id = flow.choose(link())!
    flow.update({ title: 'Data', url: 'https://example.org' })
    expect(dash.widgets.find((w) => w.id === id)!.options).toMatchObject({
      title: 'Data',
      url: 'https://example.org',
    })
    flow.resize({ w: 6, h: 3 })
    flow.nudge(1, 0)
    expect(flow.cell).toEqual(cell(1, 4, 6, 3))
  })

  it('takes the widget out with every step on it on Cancel, and keeps the rest', async () => {
    const { dash, flow } = await setup()
    flow.start()
    flow.choose(link())
    flow.update({ title: 'x' })
    flow.nudge(2, 0)
    flow.discard()
    expect(dash.widgets.map((w) => w.id)).toEqual(['a'])
    expect(dash.canUndo).toBe(false)
    expect(flow.open).toBe(true)
  })

  it('replaces the pending widget when another one is chosen', async () => {
    const { dash, flow } = await setup()
    flow.start()
    flow.choose(link())
    flow.choose(chart())
    expect(dash.widgets.map((w) => w.type)).toEqual([
      'console.tokens',
      'odh-timeseries-chart',
    ])
  })

  it('keeps it on Add, and one Undo takes all of it back while nothing else changed', async () => {
    const { dash, flow } = await setup()
    flow.start()
    const id = flow.choose(link())!
    flow.update({ title: 'x' })
    flow.nudge(1, 0)
    expect(flow.commit()).toBe(id)
    expect(flow.pending).toBeUndefined()
    expect(flow.canUndoAdded).toBe(true)
    flow.undoAdded()
    expect(dash.widgets.map((w) => w.id)).toEqual(['a'])
  })

  it('closes the panel when the widget is kept, so the dashboard is what is left to see', async () => {
    const { flow } = await setup()
    flow.start()
    flow.choose(link())
    flow.commit()
    expect(flow.open).toBe(false)
  })

  it('records the tool a pin came from on the widget and keeps what its view owns out of the form', async () => {
    const { dash, flow } = await setup()
    const id = flow.choose(link(), {
      options: { title: 'Hotels', url: 'https://databrowser.example/x' },
      origin: { tool: 'databrowser', kind: 'table-view', fixed: ['url'] },
    })!
    const placed = dash.widgets.find((w) => w.id === id)!
    expect(placed.pinned).toMatchObject({
      tool: 'databrowser',
      kind: 'table-view',
    })
    expect(flow.pending?.origin?.fixed).toEqual(['url'])
    expect(flow.pending?.given).toMatchObject({ title: 'Hotels' })
  })

  it('starts editing for a widget that arrives, and ends it again on Close when nothing else changed', async () => {
    const { dash, flow } = await setup()
    expect(dash.editing).toBe(false)
    flow.choose(link())
    expect(dash.editing).toBe(true)
    flow.close()
    expect(dash.editing).toBe(false)
    expect(flow.open).toBe(false)
  })

  it('stays in editing on Close when the person had begun it, or had changed something', async () => {
    const { dash, flow } = await setup()
    dash.startEdit()
    flow.choose(link())
    flow.close()
    expect(dash.editing).toBe(true)
    dash.cancel()
    flow.choose(link())
    flow.commit()
    flow.choose(chart())
    flow.close()
    expect(dash.editing).toBe(true)
  })

  it('does not start editing for a problem, which leaves the dashboard as it is', async () => {
    const { dash, flow } = await setup()
    flow.fail({ title: 'No', text: 'Because.', browse: true })
    expect(flow.open).toBe(true)
    expect(flow.problem).toMatchObject({ title: 'No' })
    expect(dash.editing).toBe(false)
    flow.start()
    expect(flow.problem).toBeUndefined()
    expect(dash.editing).toBe(true)
  })

  it('folds into a bar and opens again, and a new widget always arrives open', async () => {
    const { flow } = await setup()
    flow.choose(link())
    flow.minimize(true)
    expect(flow.minimized).toBe(true)
    flow.choose(chart())
    expect(flow.minimized).toBe(false)
  })

  it('ends editing when a widget cannot be put in a full dashboard that began it', async () => {
    const full = Array.from({ length: 24 }, (_, index) =>
      tokens(`w${index}`, cell(0, index, 3, 1)),
    )
    const { dash, flow } = await setup(full)
    expect(flow.choose(link())).toBeNull()
    expect(dash.editing).toBe(false)
  })

  it('lists as given only the options the link named, and nothing when it named none', async () => {
    const { flow } = await setup()
    flow.choose(link(), { options: { title: 'Hotels' } })
    expect(flow.pending?.given).toEqual({ title: 'Hotels' })
    flow.choose(link())
    expect(flow.pending?.given).toBeUndefined()
    flow.choose(link(), { options: {} })
    expect(flow.pending?.given).toBeUndefined()
  })

  it('ends the editing the flow began when its widget is undone, and keeps the one the person began', async () => {
    const { dash, flow } = await setup()
    flow.choose(link())
    flow.commit()
    flow.undoAdded()
    expect(dash.editing).toBe(false)
    dash.startEdit()
    flow.choose(link())
    flow.commit()
    flow.undoAdded()
    expect(dash.editing).toBe(true)
  })

  it('offers no Undo of the addition once something else changed', async () => {
    const { dash, flow } = await setup()
    flow.start()
    flow.choose(link())
    flow.commit()
    dash.moveWidget('lg', 'a', 0, 1)
    expect(flow.canUndoAdded).toBe(false)
  })

  it('forgets the pending widget when an undo or Cancel of editing takes it away', async () => {
    const { dash, flow } = await setup()
    flow.start()
    flow.choose(link())
    dash.undo()
    await nextTick()
    expect(flow.pending).toBeUndefined()
    flow.choose(link())
    dash.cancel()
    await nextTick()
    expect(flow.pending).toBeUndefined()
    expect(flow.open).toBe(false)
  })

  it('adds a store widget with its reference and the options of its own list', async () => {
    const { dash, flow } = await setup()
    const lookup = widgetOf(descriptor(), descriptor().uuid, 'c577cd12', {
      apiUrl: storeApi,
      origins: [storeCdn],
      requireHttps: true,
      trustedTags: new Set<string>(),
    })
    if (!lookup.ok) throw new Error('fixture')
    flow.start()
    const id = flow.choose(storeWidgetManifest, {
      store: lookup.widget,
      options: { language: 'de', showAvailability: 'true', evil: 'x' },
    })
    const placed = dash.widgets.find((w) => w.id === id)!
    expect(placed.type).toBe('store')
    expect(placed.store).toMatchObject({
      integrity: [carsharingHash],
      tag: 'carsharing-widget',
    })
    expect(placed.options).toEqual({ language: 'de', showAvailability: true })
    expect(flow.pending?.given).toEqual({
      language: 'de',
      showAvailability: true,
    })
    expect(Object.keys(flow.pending!.schema.properties)).toEqual([
      'language',
      'showAvailability',
    ])
  })
})
