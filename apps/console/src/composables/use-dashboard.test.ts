import { IamError } from '@opendatahub/api'
import type { StoredData } from '@opendatahub/api'
import { describe, expect, it, vi } from 'vitest'
import { defaultWidgets } from '../dashboard/defaults.ts'
import { serialize } from '../dashboard/document.ts'
import { MAX_WIDGETS } from '../dashboard/types.ts'
import type { PlacedWidget } from '../dashboard/types.ts'
import { NAMESPACE, useDashboard } from './use-dashboard.ts'

const defaults = () => defaultWidgets({ newcomer: false, tools: 3 })

const stored = (widgets: PlacedWidget[], version = '"3"'): StoredData => ({
  data: JSON.parse(JSON.stringify(serialize(widgets, []))),
  version,
})

function setup(initial?: StoredData) {
  const iam = {
    getData: vi.fn(async () => initial),
    putData: vi.fn(
      async (
        _name: string,
        data: Record<string, unknown>,
      ): Promise<StoredData> => ({
        data,
        version: '"4"',
      }),
    ),
  }
  return { iam, dash: useDashboard({ iam, defaults }) }
}

const precondition = () =>
  new IamError(412, 'precondition_failed', 'Read it again.')

describe('loading', () => {
  it('shows the standard dashboard while nothing is stored, and writes nothing', async () => {
    const { dash, iam } = setup(undefined)
    await dash.load()
    expect(dash.status).toBe('ready')
    expect(dash.usingDefault).toBe(true)
    expect(dash.widgets.map((widget) => widget.type)).toEqual(
      defaults().map((widget) => widget.type),
    )
    expect(iam.putData).not.toHaveBeenCalled()
  })

  it('shows an empty stored dashboard as empty, not as the standard one', async () => {
    const { dash } = setup(stored([]))
    await dash.load()
    expect(dash.usingDefault).toBe(false)
    expect(dash.isEmpty).toBe(true)
  })

  it('reads a stored dashboard', async () => {
    const { dash } = setup(stored(defaults().slice(0, 2)))
    await dash.load()
    expect(dash.widgets).toHaveLength(2)
  })

  it('reports a document it cannot read instead of replacing it', async () => {
    const { dash, iam } = setup({
      data: { schema: 1, widgets: 'x' },
      version: '"1"',
    })
    await dash.load()
    expect(dash.status).toBe('unreadable')
    expect(iam.putData).not.toHaveBeenCalled()
  })

  it('replaces what it cannot read only when the person starts again, over the version that was read', async () => {
    const { dash, iam } = setup({
      data: { schema: 1, widgets: 'x' },
      version: '"7"',
    })
    await dash.load()
    expect(dash.status).toBe('unreadable')
    dash.startFromDefault()
    expect(dash.status).toBe('ready')
    expect(dash.widgets).toHaveLength(defaults().length)
    await dash.save()
    expect(iam.putData).toHaveBeenCalledWith(NAMESPACE, expect.anything(), {
      ifMatch: '"7"',
    })
  })

  it('shows a document of another schema as read-only and offers no replacement', async () => {
    const { dash, iam } = setup({
      data: { schema: 2, widgets: [] },
      version: '"7"',
    })
    await dash.load()
    expect(dash.status).toBe('unsupported')
    dash.startFromDefault()
    expect(dash.status).toBe('unsupported')
    expect(dash.editing).toBe(false)
    expect(iam.putData).not.toHaveBeenCalled()
  })

  it('reports a failed read', async () => {
    const { dash, iam } = setup()
    iam.getData.mockRejectedValueOnce(new Error('offline'))
    await dash.load()
    expect(dash.status).toBe('error')
  })
})

describe('editing', () => {
  it('changes a draft, leaves the saved dashboard alone and undoes step by step', async () => {
    const { dash } = setup(stored(defaults()))
    await dash.load()
    dash.startEdit()
    expect(dash.dirty).toBe(false)
    const first = dash.widgets[0]!.id
    dash.remove(first)
    dash.moveWidget('lg', dash.widgets[0]!.id, 1, 0)
    expect(dash.dirty).toBe(true)
    expect(dash.saved!.widgets).toHaveLength(defaults().length)
    dash.undo()
    dash.undo()
    expect(dash.widgets).toHaveLength(defaults().length)
    expect(dash.dirty).toBe(false)
    expect(dash.canUndo).toBe(false)
  })

  it('closes the gap a removed widget leaves on every arranged layout', async () => {
    const { dash } = setup(stored(defaults()))
    await dash.load()
    dash.startEdit()
    dash.remove(dash.widgets[0]!.id)
    expect(Math.min(...dash.widgets.map((widget) => widget.layout.lg.y))).toBe(
      0,
    )
  })

  it('stops adding at the widget limit', async () => {
    const { dash } = setup(stored([]))
    await dash.load()
    dash.startEdit()
    for (let i = 0; i < MAX_WIDGETS; i++) {
      expect(dash.add('console.tokens', {})).not.toBeNull()
    }
    expect(dash.full).toBe(true)
    expect(dash.add('console.tokens', {})).toBeNull()
  })

  it('refuses a widget the catalogue does not know', async () => {
    const { dash } = setup(stored([]))
    await dash.load()
    dash.startEdit()
    expect(dash.add('odh-nonsense', {})).toBeNull()
  })

  it('marks a phone arrangement as custom and leaves the desktop one alone', async () => {
    const { dash } = setup(stored(defaults()))
    await dash.load()
    dash.startEdit()
    const lgBefore = JSON.stringify(
      dash.widgets.map((widget) => widget.layout.lg),
    )
    dash.reorderWidget('xs', dash.widgets[0]!.id, 2)
    expect(dash.custom).toEqual(['xs'])
    expect(JSON.stringify(dash.widgets.map((widget) => widget.layout.lg))).toBe(
      lgBefore,
    )
  })

  it('resets to the standard dashboard and lets that be undone', async () => {
    const { dash } = setup(stored([]))
    await dash.load()
    dash.startEdit()
    dash.resetToDefault()
    expect(dash.widgets).toHaveLength(defaults().length)
    dash.undo()
    expect(dash.isEmpty).toBe(true)
  })

  it('drops the changes on cancel', async () => {
    const { dash } = setup(stored(defaults()))
    await dash.load()
    dash.startEdit()
    dash.remove(dash.widgets[0]!.id)
    dash.cancel()
    expect(dash.editing).toBe(false)
    expect(dash.widgets).toHaveLength(defaults().length)
  })
})

describe('saving', () => {
  it('creates the document only if nothing is stored yet', async () => {
    const { dash, iam } = setup(undefined)
    await dash.load()
    dash.startEdit()
    dash.remove(dash.widgets[0]!.id)
    expect(await dash.save()).toBe(true)
    expect(iam.putData).toHaveBeenCalledWith(NAMESPACE, expect.anything(), {
      create: true,
    })
    expect(dash.usingDefault).toBe(false)
    expect(dash.editing).toBe(false)
  })

  it('writes over the version it read, and the next write over the one it got back', async () => {
    const { dash, iam } = setup(stored(defaults()))
    await dash.load()
    dash.startEdit()
    dash.remove(dash.widgets[0]!.id)
    await dash.save()
    expect(iam.putData).toHaveBeenLastCalledWith(NAMESPACE, expect.anything(), {
      ifMatch: '"3"',
    })
    dash.startEdit()
    dash.remove(dash.widgets[0]!.id)
    await dash.save()
    expect(iam.putData).toHaveBeenLastCalledWith(NAMESPACE, expect.anything(), {
      ifMatch: '"4"',
    })
  })

  it('keeps the draft on a conflict and lets the person keep it over the other version', async () => {
    const { dash, iam } = setup(stored(defaults()))
    await dash.load()
    dash.startEdit()
    dash.remove(dash.widgets[0]!.id)
    iam.putData.mockRejectedValueOnce(precondition())
    expect(await dash.save()).toBe(false)
    expect(dash.failure).toBe('conflict')
    expect(dash.editing).toBe(true)

    iam.getData.mockResolvedValueOnce({ ...stored([]), version: '"9"' })
    await dash.keepMine()
    expect(dash.failure).toBeNull()
    await dash.save()
    expect(iam.putData).toHaveBeenLastCalledWith(NAMESPACE, expect.anything(), {
      ifMatch: '"9"',
    })
  })

  it('reloads the stored dashboard and drops the draft after a conflict', async () => {
    const { dash, iam } = setup(stored(defaults()))
    await dash.load()
    dash.startEdit()
    dash.remove(dash.widgets[0]!.id)
    iam.putData.mockRejectedValueOnce(precondition())
    await dash.save()
    iam.getData.mockResolvedValueOnce(stored(defaults().slice(0, 1), '"9"'))
    await dash.load()
    expect(dash.editing).toBe(false)
    expect(dash.widgets).toHaveLength(1)
    expect(dash.failure).toBeNull()
  })

  it.each([
    ['a network failure', new Error('offline'), 'error'],
    ['a server error', new IamError(500, 'internal', 'x'), 'error'],
    [
      'a document IAM finds too large',
      new IamError(413, 'too_large', 'x'),
      'too-large',
    ],
  ])('keeps the draft on %s', async (_name, error, expected) => {
    const { dash, iam } = setup(stored(defaults()))
    await dash.load()
    dash.startEdit()
    dash.remove(dash.widgets[0]!.id)
    iam.putData.mockRejectedValueOnce(error)
    expect(await dash.save()).toBe(false)
    expect(dash.failure).toBe(expected)
    expect(dash.dirty).toBe(true)
  })

  it('refuses to send a document over the console limit', async () => {
    const { dash, iam } = setup(stored([]))
    await dash.load()
    dash.startEdit()
    for (let i = 0; i < MAX_WIDGETS; i++) {
      dash.add('console.databrowser-link', {
        title: 't'.repeat(60),
        label: 'x'.repeat(40),
        dataset: 'd'.repeat(120),
        filters: Array.from({ length: 6 }, () => ({
          field: 'f'.repeat(60),
          operator: 'in',
          value: 'v'.repeat(120),
        })),
        rawFilter: 'f'.repeat(400),
        columns: Array.from({ length: 12 }, () => 'c'.repeat(60)),
        sort: 's'.repeat(60),
      })
    }
    expect(await dash.save()).toBe(false)
    expect(dash.failure).toBe('too-large')
    expect(iam.putData).not.toHaveBeenCalled()
  })
})

describe('a document over the widget limit', () => {
  const over = Array.from({ length: MAX_WIDGETS + 2 }, (_, i) => ({
    ...defaults()[0]!,
    id: `w${i}`,
  }))

  it('is read in full, and cannot be saved until it is trimmed', async () => {
    const { dash, iam } = setup(stored(over))
    await dash.load()
    expect(dash.widgets).toHaveLength(MAX_WIDGETS + 2)
    dash.startEdit()
    dash.moveWidget('lg', 'w0', 1, 0)
    expect(await dash.save()).toBe(false)
    expect(dash.failure).toBe('too-many')
    expect(dash.over).toBe(2)
    expect(iam.putData).not.toHaveBeenCalled()
    dash.remove('w0')
    dash.remove('w1')
    expect(await dash.save()).toBe(true)
  })
})

describe('pinning', () => {
  it('adds the widget below the rest and saves', async () => {
    const { dash, iam } = setup(stored(defaults()))
    await dash.load()
    const ok = await dash.addAndSave(
      'odh-map-view',
      { title: 'Parking' },
      {
        tool: 'catalog',
        kind: 'map',
        at: '2026-11-25T08:00:00.000Z',
      },
    )
    expect(ok).toBe(true)
    const sent = iam.putData.mock.calls[0]![1] as { widgets: PlacedWidget[] }
    expect(sent.widgets.at(-1)).toMatchObject({
      type: 'odh-map-view',
      pinned: { tool: 'catalog' },
    })
  })

  it('reads the newer dashboard and pins onto it when another tab saved first', async () => {
    const { dash, iam } = setup(stored(defaults()))
    await dash.load()
    iam.putData.mockRejectedValueOnce(precondition())
    iam.getData.mockResolvedValueOnce(stored(defaults().slice(0, 2), '"8"'))
    expect(await dash.addAndSave('odh-map-view', {})).toBe(true)
    const sent = iam.putData.mock.calls[1]![1] as { widgets: PlacedWidget[] }
    expect(sent.widgets).toHaveLength(3)
    expect(iam.putData).toHaveBeenLastCalledWith(NAMESPACE, expect.anything(), {
      ifMatch: '"8"',
    })
  })

  it('gives up with the failure when the save fails for another reason', async () => {
    const { dash, iam } = setup(stored(defaults()))
    await dash.load()
    iam.putData.mockRejectedValueOnce(new Error('offline'))
    expect(await dash.addAndSave('odh-map-view', {})).toBe(false)
    expect(dash.failure).toBe('error')
  })

  it('refuses a pin on a full dashboard', async () => {
    const { dash } = setup(
      stored(
        Array.from({ length: MAX_WIDGETS }, (_, i) => ({
          ...defaults()[0]!,
          id: `w${i}`,
        })),
      ),
    )
    await dash.load()
    expect(await dash.addAndSave('odh-map-view', {})).toBe(false)
  })
})

describe('the size a new widget starts with', () => {
  it('fits the tools to how many the person has', async () => {
    const iam = {
      getData: vi.fn(async () => undefined),
      putData: vi.fn(),
    }
    const dash = useDashboard({
      iam,
      defaults,
      context: () => ({ tools: 5 }),
    })
    await dash.load()
    dash.startEdit()
    dash.add('console.tools', {})
    dash.add('console.tokens', {})
    const [tools, tokens] = dash.widgets.slice(-2)
    expect(tools!.layout.lg).toMatchObject({ w: 8, h: 7 })
    expect(tokens!.layout.lg.h).toBe(3)
  })
})
