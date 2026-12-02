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
    expect(flow.pending?.prefilled).toBe(true)
    expect(Object.keys(flow.pending!.schema.properties)).toEqual([
      'language',
      'showAvailability',
    ])
  })
})
