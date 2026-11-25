import { describe, expect, it } from 'vitest'
import { addStep, loadFlow, removeStep } from '../../../flowdoc/index.ts'
import { deletionWarning } from './deletion.ts'
import {
  columnLayout,
  elkLayout,
  freeSpot,
  layoutKey,
  spotAfter,
} from './layout.ts'
import { buildCanvasModel } from './model.ts'
import { neighbour, type Box } from './navigation.ts'
import {
  filterEntries,
  groupEntries,
  newStepId,
  paletteEntries,
} from './palette.ts'
import { contentFlow, stepTypes } from '../../../../test/canvas.ts'

const flow = contentFlow()
const model = buildCanvasModel(flow, stepTypes)

describe('layout', () => {
  it('puts a step to the right of everything it waits for', async () => {
    for (const positions of [columnLayout(model), await elkLayout(model)]) {
      for (const edge of model.edges) {
        const from = positions.get(edge.from)!
        const to = positions.get(edge.to)!
        expect(to.x, `${edge.from} -> ${edge.to}`).toBeGreaterThan(from.x)
      }
    }
  })

  it('puts the finally steps in a phase after every other step', async () => {
    const finalIds = model.nodes
      .filter((node) => node.finally)
      .map((node) => node.id)
    expect(finalIds.length).toBeGreaterThan(0)
    for (const positions of [columnLayout(model), await elkLayout(model)]) {
      const lastOther = Math.max(
        ...model.nodes
          .filter((node) => !node.finally)
          .map((node) => positions.get(node.id)!.x),
      )
      for (const id of finalIds) {
        expect(positions.get(id)!.x, id).toBeGreaterThan(lastOther)
      }
    }
  })

  it('places every node once and apart from the others', async () => {
    const positions = await elkLayout(model)
    expect(positions.size).toBe(model.nodes.length)
    for (const a of model.nodes) {
      for (const b of model.nodes) {
        if (a.id >= b.id) continue
        const p = positions.get(a.id)!
        const q = positions.get(b.id)!
        const apart =
          p.x + a.width <= q.x ||
          q.x + b.width <= p.x ||
          p.y + a.height <= q.y ||
          q.y + b.height <= p.y
        expect(apart, `${a.id} and ${b.id} overlap`).toBe(true)
      }
    }
  })

  it('lays out a flow with a cycle without hanging', async () => {
    const cyclic = loadFlow(`format: 1
name: loop
target: distribution
steps:
  - id: a
    kind: builtin
    uses: probe.http
    after: [b]
  - id: b
    kind: builtin
    uses: probe.http
    after: [a]
`)
    const loop = buildCanvasModel(cyclic, stepTypes)
    expect((await elkLayout(loop)).size).toBe(2)
    expect(columnLayout(loop).size).toBe(2)
  })

  it('moves nodes only when the shape of the graph changes', () => {
    const statuses = [
      { stepId: 'fetch', status: 'failed', attempts: 1 },
    ] as const
    const overlay = buildCanvasModel(flow, stepTypes, [...statuses])
    expect(layoutKey(overlay)).toBe(layoutKey(model))
    const grown = buildCanvasModel(
      addStep(flow, { id: 'extra', kind: 'builtin', uses: 'probe.http' }),
      stepTypes,
    )
    expect(layoutKey(grown)).not.toBe(layoutKey(model))
  })
})

describe('keyboard navigation between steps', () => {
  const boxes = new Map<string, Box>([
    ['a', { x: 0, y: 0, width: 100, height: 50 }],
    ['b', { x: 200, y: 0, width: 100, height: 50 }],
    ['c', { x: 200, y: 100, width: 100, height: 50 }],
    ['d', { x: 400, y: 100, width: 100, height: 50 }],
  ])

  it.each([
    ['a', 'right', 'b'],
    ['b', 'down', 'c'],
    ['c', 'up', 'b'],
    ['c', 'right', 'd'],
    ['d', 'left', 'c'],
    ['a', 'left', undefined],
    ['d', 'down', undefined],
  ] as const)('%s %s goes to %s', (from, direction, to) => {
    expect(neighbour(boxes, from, direction)).toBe(to)
  })
})

describe('palette', () => {
  const entries = paletteEntries(stepTypes, [
    { name: 'content.geometry', language: 'python', description: 'Geometry.' },
  ])

  it('lists registry types and scripts', () => {
    expect(entries.map((entry) => [entry.kind, entry.uses])).toContainEqual([
      'script',
      'content.geometry',
    ])
    expect(entries.map((entry) => entry.uses)).toContain('geo.ingest')
  })

  it('suggests a finally step for the writer of the flow slice only', () => {
    const suggest = (uses: string) =>
      entries.find((entry) => entry.uses === uses)?.suggestsFinally
    expect(suggest('catalog.enhancement')).toBe(true)
    expect(suggest('geo.ingest')).toBe(false)
    expect(suggest('content.geometry')).toBe(false)
  })

  it('filters by every word', () => {
    expect(filterEntries(entries, 'geo ingest').map((e) => e.uses)).toEqual([
      'geo.ingest',
    ])
    expect(filterEntries(entries, 'zzz')).toEqual([])
    expect(filterEntries(entries, '')).toHaveLength(entries.length)
  })

  it('searches the title, the summary and the id', () => {
    const found = (query: string) =>
      filterEntries(entries, query).map((entry) => entry.uses)
    expect(found('publish the map')).toEqual(['geo.ingest'])
    expect(found('tile server')).toEqual(['geo.ingest'])
    expect(found('fetch.crawl')).toEqual(['fetch.crawl'])
  })

  it('makes unique kebab-case ids', () => {
    expect(newStepId(flow, 'geo.ingest')).toBe('geo-ingest')
    expect(newStepId(flow, 'fetch.crawl')).toBe('fetch-crawl')
    const taken = addStep(flow, {
      id: 'geo-ingest',
      kind: 'builtin',
      uses: 'geo.ingest',
    })
    expect(newStepId(taken, 'geo.ingest')).toBe('geo-ingest-2')
    expect(newStepId(flow, 'Weird Name@3')).toBe('weird-name')
    expect(newStepId(flow, '9')).toBe('step')
  })
})

describe('palette groups', () => {
  it('groups by what the step is for, in the order of the nodes panel', () => {
    const groups = groupEntries(
      paletteEntries(stepTypes, [
        { name: 'content.geometry', language: 'python' },
      ]),
    )
    const names = groups.map((group) => group.category)
    expect(names).toEqual(['fetch', 'read', 'script', 'layers', 'write'])
    const scripts = groups.find((group) => group.category === 'script')!
    expect(scripts.entries.map((entry) => entry.uses)).toEqual([
      'content.geometry',
    ])
    expect(scripts.entries[0]!.title).toBe('content.geometry')
  })

  it('titles a step type by its title and says what it does in one line', () => {
    const crawl = paletteEntries(stepTypes, []).find(
      (entry) => entry.uses === 'fetch.crawl',
    )!
    expect(crawl.title).toBe('Download all pages')
    expect(crawl.description).toMatch(/^Downloads every page/)
    expect(crawl.detail).toBe('fetch.crawl')
  })
})

describe('deletion warning', () => {
  it('lists the references that stay and the after entries that go', () => {
    const warning = deletionWarning(flow, 'tiles')
    expect(warning.references.map((item) => item.path)).toEqual([
      'steps[8].with.preview',
      'steps[8].with.warnings[1]',
    ])
    expect(warning.references.every((item) => item.stepId === 'write')).toBe(
      true,
    )
    expect(deletionWarning(flow, 'write-schema').afters).toEqual(['write'])
  })

  it('matches what removing the step leaves behind', () => {
    const after = removeStep(flow, 'tiles')
    expect(after.text).toContain('steps.tiles.outputs.preview')
  })

  it('has nothing to say about a step nobody uses', () => {
    expect(deletionWarning(flow, 'write')).toEqual({
      references: [],
      afters: [],
    })
  })
})

describe('placing a new step', () => {
  const box = { width: 300, height: 100 }

  it('takes the free spot nearest to where it was asked', () => {
    expect(freeSpot([], { x: 10, y: 20 }, box)).toEqual({ x: 10, y: 20 })
    expect(
      freeSpot(
        [{ x: 0, y: 0, width: 300, height: 100 }],
        { x: 10, y: 20 },
        box,
      ),
    ).toEqual({ x: 10, y: 100 })
  })

  it('goes to the right of its parent, in a row nobody uses', () => {
    const parent = { x: 0, y: 0, width: 300, height: 100 }
    const taken = [parent, { x: 410, y: 0, width: 300, height: 100 }]
    const spot = spotAfter(parent, taken)
    expect(spot.x).toBe(380)
    expect(spot.y).toBeGreaterThanOrEqual(100)
  })

  it('lands on the grid the canvas snaps to', () => {
    const spot = spotAfter({ x: 13, y: 27, width: 240, height: 72 }, [])
    expect(spot.x % 20).toBe(0)
    expect(spot.y % 20).toBe(0)
  })
})
