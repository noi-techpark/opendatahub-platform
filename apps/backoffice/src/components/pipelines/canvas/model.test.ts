import { describe, expect, it } from 'vitest'
import { loadFlow } from '../../../flowdoc/index.ts'
import { validVectors } from '../../../../test/flows/vectors.ts'
import {
  ConnectionRefused,
  IN_HANDLE,
  OUT_HANDLE,
  areaOf,
  buildCanvasModel,
  checkConnection,
  describeCondition,
  nodeLabel,
  inHandle,
  nodeHeight,
  outHandle,
  portOfHandle,
  subline,
  typesFit,
} from './model.ts'
import { contentFlow, stepTypes } from '../../../../test/canvas.ts'
import { english } from '../../../../test/english.ts'

const model = buildCanvasModel(contentFlow(), stepTypes)
const node = (id: string) => model.nodes.find((item) => item.id === id)!
const edge = (from: string, to: string) =>
  model.edges.filter((item) => item.from === from && item.to === to)

describe('canvas model of the content flow', () => {
  it('has a node per step in file order', () => {
    expect(model.nodes.map((item) => item.id)).toEqual([
      'fetch',
      'descriptions',
      'schema',
      'write-schema',
      'shapes',
      'geometry',
      'summary',
      'tiles',
      'write',
    ])
  })

  it('takes ports from the registry and from declared script outputs', () => {
    expect(node('fetch').kind).toBe('builtin')
    expect(node('fetch').inputs.map((port) => port.name)).toEqual([
      'url',
      'pageSize',
      'compareWith',
    ])
    expect(node('fetch').outputs.map((port) => port.name)).toContain('records')
    expect(node('geometry').kind).toBe('script')
    expect(node('geometry').outputs).toEqual([
      expect.objectContaining({ name: 'features', type: 'file' }),
      expect.objectContaining({ name: 'stats', type: 'object' }),
    ])
  })

  it('marks required inputs the step leaves unset', () => {
    const bare = buildCanvasModel(
      loadFlow(`format: 1
name: bare
target: distribution
steps:
  - id: write
    kind: builtin
    uses: write.enhancement
  - id: other
    kind: builtin
    uses: unknown.type
    with: {anything: 1}
`),
      stepTypes,
    )
    const [write, other] = bare.nodes
    expect(write!.inputs).toEqual([
      expect.objectContaining({ name: 'records', required: true, set: false }),
    ])
    expect(write!.known).toBe(true)
    expect(other!.known).toBe(false)
    expect(other!.inputs).toEqual([
      expect.objectContaining({ name: 'anything', set: true }),
    ])
  })

  it('shows an output the flow refers to although the step does not declare it', () => {
    const preview = node('summary').outputs.find(
      (port) => port.name === 'geometry',
    )
    expect(preview?.undeclared).toBe(true)
    expect(node('geometry').outputs.some((port) => port.undeclared)).toBe(false)
  })

  it('summarises when and stopIf conditions', () => {
    expect(
      node('tiles').when.map((item) => describeCondition(english, item)),
    ).toEqual([
      'distribution.nature is not one of realtime',
      'steps.geometry.outputs.stats.features is greater than 0',
    ])
    expect(
      node('fetch').stopIf.map((item) => describeCondition(english, item)),
    ).toEqual(['steps.fetch.outputs.changed equals false'])
  })

  it('gives every node one width, a height from its rows, and run-order handles on each side', () => {
    expect(new Set(model.nodes.map((item) => item.width)).size).toBe(1)
    for (const item of model.nodes) {
      expect(item.height).toBe(nodeHeight(item.rows, item.hidden))
    }
    expect(IN_HANDLE).not.toBe(OUT_HANDLE)
    expect(inHandle('records')).toBe('in:records')
    expect(portOfHandle(outHandle('records'))).toEqual({
      side: 'out',
      name: 'records',
    })
    expect(portOfHandle(IN_HANDLE)).toBeNull()
  })

  it('picks an icon area from the kind and the family of the type', () => {
    expect(node('fetch').area).toBe('fetch')
    expect(node('geometry').area).toBe('script')
    expect(node('tiles').area).toBe('geo')
    expect(node('write').area).toBe('catalog')
    expect(areaOf('go', 'records.schema')).toBe('go')
    expect(areaOf('builtin', 'probe.http')).toBe('builtin')
    expect(areaOf('builtin', 'query.sql')).toBe('query')
  })

  it('draws one edge per pair of steps, whatever number of references join them', () => {
    expect(edge('fetch', 'geometry')).toHaveLength(1)
    expect(edge('fetch', 'geometry')[0]).toMatchObject({
      relation: 'dependency',
      sourceHandle: OUT_HANDLE,
      targetHandle: IN_HANDLE,
      dashed: false,
    })
    const reasons = edge('geometry', 'tiles')[0]!.reasons.map(
      (reason) => reason.kind,
    )
    expect(reasons).toEqual(expect.arrayContaining(['with', 'when']))
    expect(edge('geometry', 'tiles')).toHaveLength(1)
  })

  it('tells an after entry from a reference', () => {
    const waits = edge('write-schema', 'write')[0]!
    expect(waits.waits).toBe(true)
    expect(waits.reasons.map((reason) => reason.kind)).toEqual(['after'])
    expect(edge('fetch', 'geometry')[0]!.waits).toBe(false)
  })

  it('dashes an edge that only a condition draws', () => {
    const flow = loadFlow(`format: 1
name: gate
target: distribution
steps:
  - id: fetch
    kind: builtin
    uses: fetch.crawl
  - id: write
    kind: builtin
    uses: write.enhancement
    when:
      - {field: steps.fetch.outputs.changed, equals: true}
`)
    const gated = buildCanvasModel(flow, stepTypes).edges
    expect(gated).toEqual([
      expect.objectContaining({ relation: 'condition', dashed: true }),
    ])
  })

  it('keeps one edge per distinct connection', () => {
    const ids = model.edges.map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('run overlay', () => {
  const statuses = [
    { stepId: 'fetch', status: 'succeeded', attempts: 1 },
    { stepId: 'geometry', status: 'failed', attempts: 3 },
    { stepId: 'tiles', status: 'skipped', attempts: 0 },
  ] as const

  it('attaches the status of each step to its node', () => {
    const overlay = buildCanvasModel(contentFlow(), stepTypes, [...statuses])
    const byId = (id: string) => overlay.nodes.find((item) => item.id === id)!
    expect(byId('fetch').run?.status).toBe('succeeded')
    expect(byId('geometry').run).toMatchObject({
      status: 'failed',
      attempts: 3,
    })
    expect(byId('write').run).toBeUndefined()
    expect(nodeLabel(english, byId('geometry'))).toContain('status Failed')
  })

  it('dashes the edges of a skipped step', () => {
    const overlay = buildCanvasModel(contentFlow(), stepTypes, [...statuses])
    const touching = overlay.edges.filter(
      (item) => item.from === 'tiles' || item.to === 'tiles',
    )
    expect(touching.length).toBeGreaterThan(0)
    expect(touching.every((item) => item.dashed && item.skipped)).toBe(true)
    expect(
      overlay.edges.find(
        (item) => item.from === 'fetch' && item.to === 'shapes',
      )?.dashed,
    ).toBe(false)
  })

  it('marks the finally steps and nothing else', () => {
    expect(model.nodes.filter((item) => item.finally).map((i) => i.id)).toEqual(
      ['write'],
    )
    expect(nodeLabel(english, node('write'))).toContain('finally step')
    expect(nodeLabel(english, node('fetch'))).not.toContain('finally')
  })
})

describe('typed connections', () => {
  it.each([
    ['string', 'string', true],
    ['integer', 'number', true],
    ['number', 'integer', false],
    ['file', 'string', false],
    [undefined, 'string', true],
    ['list', undefined, true],
  ] as const)('fits %s into %s: %s', (have, want, fits) => {
    expect(typesFit(have, want)).toBe(fits)
  })

  it('lets a step wait for another', () => {
    expect(() => checkConnection(model, 'fetch', 'write')).not.toThrow()
  })

  it('refuses a step that waits for a finally step unless it is one too', () => {
    expect(() => checkConnection(model, 'write', 'shapes')).toThrow(
      /finally step.*cannot wait for it/,
    )
    const flow = loadFlow(`format: 1
name: tail
target: distribution
steps:
  - id: write
    kind: builtin
    uses: write.enhancement
    finally: true
  - id: report
    kind: builtin
    uses: write.enhancement
    finally: true
`)
    expect(() =>
      checkConnection(buildCanvasModel(flow, stepTypes), 'write', 'report'),
    ).not.toThrow()
  })

  it('refuses a step for itself', () => {
    expect(() => checkConnection(model, 'fetch', 'fetch')).toThrow(
      ConnectionRefused,
    )
    expect(() => checkConnection(model, 'fetch', 'fetch')).toThrow(/itself/)
  })
})

describe('describeCondition', () => {
  it('reads each operator as words', () => {
    expect(describeCondition(english, { field: 'a.b', exists: true })).toBe(
      'a.b exists',
    )
    expect(describeCondition(english, { field: 'a.b', exists: false })).toBe(
      'a.b is missing',
    )
    expect(describeCondition(english, { field: 'a.b', in: ['x', 'y'] })).toBe(
      'a.b is one of x, y',
    )
    expect(describeCondition(english, { field: 'a.b', lessThan: 3 })).toBe(
      'a.b is less than 3',
    )
  })
})

describe('a forEach step', () => {
  const vector = validVectors.find((item) => item.name === 'foreach')!
  const each = buildCanvasModel(loadFlow(vector.text), stepTypes, [
    { stepId: 'feed', status: 'running', attempts: 1, items: 5 },
  ])
  const feed = each.nodes.find((item) => item.id === 'feed')!

  it('carries what it fans out over, with the engine defaults for what is left out', () => {
    expect(feed.forEach).toEqual({
      items: '${steps.discover.outputs.feeds}',
      as: 'feed',
      maxParallel: 4,
      maxItems: 30,
    })
    expect(
      each.nodes.find((item) => item.id === 'discover')?.forEach,
    ).toBeUndefined()
    const bare = buildCanvasModel(
      loadFlow(vector.text.replace(', maxParallel: 4, maxItems: 30', '')),
      stepTypes,
    )
    expect(bare.nodes.find((item) => item.id === 'feed')?.forEach).toEqual(
      expect.objectContaining({ maxParallel: 4, maxItems: 50 }),
    )
  })

  it('offers its outputs as lists and says so in its name', () => {
    expect(feed.outputs.map((port) => [port.name, port.type])).toEqual([
      ['changed', 'list'],
      ['sourceVersion', 'list'],
      ['snapshot', 'list'],
    ])
    expect(nodeLabel(english, feed)).toContain('runs once for each feed')
    expect(nodeLabel(english, feed)).toContain('up to 4 at a time')
  })

  it('counts its items from the run', () => {
    expect(feed.run).toEqual({ status: 'running', attempts: 1, items: 5 })
  })

  it('draws the list as a dependency of the step on the step that gives it', () => {
    const edges = each.edges.filter(
      (item) => item.from === 'discover' && item.to === 'feed',
    )
    expect(edges).toHaveLength(1)
    expect(edges[0]!.reasons.map((reason) => reason.kind)).toContain('items')
  })
})

describe('canvas model with a trigger and problems', () => {
  const extras = {
    trigger: {
      lines: ['Rule: Open Data Hub content, every day'],
      empty: false,
    },
    problems: { tiles: 2 },
  }
  const withTrigger = buildCanvasModel(contentFlow(), stepTypes, [], extras)

  it('adds the trigger apart from the steps', () => {
    expect(withTrigger.nodes).toHaveLength(model.nodes.length)
    expect(withTrigger.trigger).toMatchObject({
      id: '@trigger',
      lines: extras.trigger.lines,
      empty: false,
    })
    expect(buildCanvasModel(contentFlow(), stepTypes).trigger).toBeUndefined()
  })

  it('starts exactly the steps that wait for nothing', () => {
    const started = withTrigger.edges
      .filter((item) => item.relation === 'trigger')
      .map((item) => item.to)
    const waiting = new Set(model.edges.map((item) => item.to))
    expect(started.sort()).toEqual(
      model.nodes
        .map((item) => item.id)
        .filter((id) => !waiting.has(id))
        .sort(),
    )
    expect(started).toContain('fetch')
    expect(
      withTrigger.edges.filter((item) => item.relation !== 'trigger'),
    ).toEqual(model.edges)
  })

  it('counts the problems of a step and names them in its label', () => {
    const tiles = withTrigger.nodes.find((item) => item.id === 'tiles')!
    expect(tiles.problems).toBe(2)
    expect(nodeLabel(english, tiles)).toContain('2 problems')
    expect(
      withTrigger.nodes.find((item) => item.id === 'fetch')!.problems,
    ).toBe(0)
  })
})

describe('typed sockets', () => {
  const sockets = loadFlow(`format: 1
name: sockets
target: distribution
steps:
  - id: fetch
    kind: builtin
    uses: fetch.crawl
    with:
      pageSize: 50
  - id: write
    kind: builtin
    uses: write.enhancement
    after: [fetch]
    with:
      records: \${steps.fetch.outputs.records}
`)
  const built = buildCanvasModel(sockets, stepTypes)
  const fetch = built.nodes.find((item) => item.id === 'fetch')!
  const write = built.nodes.find((item) => item.id === 'write')!

  it('shows the step type title large and keeps the id apart', () => {
    expect(fetch.heading).toBe('Download all pages')
    expect(fetch.title).toBe('fetch')
    expect(fetch.category).toBe('fetch')
    expect(node('geometry').heading).toBe('content.geometry')
    expect(node('geometry').category).toBe('script')
  })

  it('shows what is connected or required and folds the rest', () => {
    const shown = (item: typeof fetch) =>
      item.inputs.filter((port) => port.shown).map((port) => port.name)
    expect(shown(fetch)).toEqual([])
    expect(shown(write)).toEqual(['records'])
    expect(fetch.inputs.find((port) => port.name === 'pageSize')?.shown).toBe(
      false,
    )
    expect(fetch.hidden).toBe(3)
    expect(fetch.rows.map((row) => row.output?.name)).toEqual([
      'records',
      'changed',
      'sourceVersion',
    ])
    expect(fetch.expanded).toBe(false)
  })

  it('shows every socket of an expanded card', () => {
    const open = buildCanvasModel(sockets, stepTypes, [], {
      expanded: new Set(['fetch']),
    }).nodes.find((item) => item.id === 'fetch')!
    expect(open.expanded).toBe(true)
    expect(open.rows.map((row) => row.input?.name).filter(Boolean)).toEqual([
      'url',
      'pageSize',
      'compareWith',
    ])
    expect(open.height).toBeGreaterThan(fetch.height)
  })

  it('draws an input that holds one output as a wire', () => {
    expect(built.wires).toEqual([
      expect.objectContaining({
        from: 'fetch',
        output: 'records',
        to: 'write',
        input: 'records',
        type: 'file',
      }),
    ])
    expect(write.inputs[0]).toMatchObject({ wired: true, shown: true })
    expect(subline(english, write.inputs[0]!)).toBe('')
  })

  it('shows an input with a default as pre-wired, not missing', () => {
    const url = fetch.inputs.find((port) => port.name === 'url')!
    expect(url).toMatchObject({
      set: false,
      default: '${distribution.accessURL}',
    })
    expect(subline(english, url)).toBe('from distribution · access URL')
  })

  it('reads a mapped input and a typed value as a second line', () => {
    const page = fetch.inputs.find((port) => port.name === 'pageSize')!
    expect(page.value).toBe('50')
    expect(subline(english, page)).toBe('50')
    const mapped = node('fetch').inputs.find((port) => port.name === 'url')!
    expect(subline(english, mapped)).toBe('from distribution · access URL')
  })

  it('keeps every dependency that is not a wire as a run-order edge', () => {
    const [dependency] = built.edges
    expect(dependency!.waits).toBe(true)
    expect(dependency!.reasons.map((reason) => reason.kind).sort()).toEqual([
      'after',
      'with',
    ])
    expect(dependency!.reasons.filter((reason) => reason.wire)).toHaveLength(1)
  })
})
