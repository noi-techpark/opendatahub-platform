import { describe, expect, it } from 'vitest'
import { FlowEditError, loadFlow } from './document.ts'
import {
  addCondition,
  insertCondition,
  removeCondition,
  setConditions,
  updateCondition,
} from './conditions.ts'
import {
  setConcurrency,
  setDescription,
  setFinally,
  setResources,
  setSlice,
  setRetry,
  setTimeoutSeconds,
} from './fields.ts'
import { connect } from './connections.ts'
import { addStep } from './steps.ts'
import { removeParam, renameParam, setParam } from './params.ts'
import {
  changedLines,
  comments,
  demo,
  expectClean,
  load,
  replaceOnce,
} from '../../test/flows/fixtures.ts'
import { bundleFlows, validVectors } from '../../test/flows/vectors.ts'

describe('conditions', () => {
  it('adds a first condition as a new when block', () => {
    const flow = expectClean(
      addCondition(load(), 'schema', 'when', {
        field: 'steps.fetch.outputs.stats.features',
        greaterThan: 0,
      }),
    )
    expect(changedLines(demo, flow.text)).toEqual({
      removed: [],
      added: [
        '    when:',
        '      - {field: steps.fetch.outputs.stats.features, greaterThan: 0}',
      ],
    })
    expect(flow.graph.dependencies('schema')).toEqual(['fetch'])
  })

  it('appends to an existing list and inserts at a position', () => {
    const added = expectClean(
      addCondition(load(), 'write', 'when', {
        field: 'run.force',
        equals: false,
      }),
    )
    expect(changedLines(demo, added.text)).toEqual({
      removed: [],
      added: ['      - {field: run.force, equals: false}'],
    })
    const front = expectClean(
      insertCondition(load(), 'write', 'when', 0, {
        field: 'params.pageSize',
        lessThan: 1000,
      }),
    )
    expect(front.text).toContain(
      '    when:\n      - {field: params.pageSize, lessThan: 1000}\n      - {field: distribution.nature',
    )
  })

  it('updates one condition in place, leaving a comment on its line', () => {
    const text = replaceOnce(
      demo,
      '      - {field: steps.fetch.outputs.changed, equals: false}\n',
      '      - {field: steps.fetch.outputs.changed, equals: false}   # skip when unchanged\n',
    )
    const flow = expectClean(
      updateCondition(loadFlow(text), 'fetch', 'stopIf', 0, {
        field: 'steps.fetch.outputs.changed',
        in: [false, 'no'],
      }),
    )
    expect(changedLines(text, flow.text)).toEqual({
      removed: [
        '      - {field: steps.fetch.outputs.changed, equals: false}   # skip when unchanged',
      ],
      added: [
        '      - {field: steps.fetch.outputs.changed, in: [false, no]}   # skip when unchanged',
      ],
    })
  })

  it('removes one condition and the key with the last one', () => {
    const flow = expectClean(removeCondition(load(), 'write', 'when', 0))
    expect(changedLines(demo, flow.text)).toEqual({
      removed: [
        '    when:',
        '      - {field: distribution.nature, notIn: [realtime]}',
      ],
      added: [],
    })
  })

  it('syncs a whole list, touching only the entries that differ', () => {
    const base = expectClean(
      setConditions(load(), 'write', 'when', [
        { field: 'distribution.nature', notIn: ['realtime'] },
        { field: 'run.force', equals: false },
        { field: 'params.pageSize', greaterThan: 1 },
      ]),
    )
    const next = expectClean(
      setConditions(base, 'write', 'when', [
        { field: 'distribution.nature', notIn: ['realtime'] },
        { field: 'run.force', equals: true },
      ]),
    )
    expect(changedLines(base.text, next.text)).toEqual({
      removed: [
        '      - {field: run.force, equals: false}',
        '      - {field: params.pageSize, greaterThan: 1}',
      ],
      added: ['      - {field: run.force, equals: true}'],
    })
  })

  it('supports every simple operator', () => {
    let flow = load()
    const all = [
      { field: 'a.b', equals: 'x' },
      { field: 'a.b', notEquals: 3 },
      { field: 'a.b', in: ['x', 'y'] },
      { field: 'a.b', notIn: [1, 2] },
      { field: 'a.b', exists: true },
      { field: 'a.b', greaterThan: 1.5 },
      { field: 'a.b', lessThan: -2 },
    ]
    flow = expectClean(setConditions(flow, 'schema', 'stopIf', all))
    const steps = flow.definition?.steps as { stopIf: unknown[] }[]
    expect(steps[1]!.stopIf).toEqual(all)
  })

  it.each([
    ['no operator', { field: 'a.b' }],
    ['two operators', { field: 'a.b', equals: 1, exists: true }],
    ['an empty field', { field: ' ', equals: 1 }],
    ['equals null', { field: 'a.b', equals: null }],
    ['null in a list', { field: 'a.b', in: [1, null] }],
    ['a non-number', { field: 'a.b', greaterThan: 'x' }],
  ])('refuses %s', (_name, condition) => {
    expect(() =>
      addCondition(load(), 'schema', 'when', condition as never),
    ).toThrow(FlowEditError)
  })

  it('refuses a stopIf that adds a loop through when', () => {
    expect(() =>
      addCondition(load(), 'fetch', 'when', {
        field: 'steps.write.outputs.x',
        exists: true,
      }),
    ).toThrow(/cycle/)
  })

  it('does not treat stopIf on the step own outputs as a loop', () => {
    expect(() =>
      addCondition(load(), 'schema', 'stopIf', {
        field: 'steps.schema.outputs.done',
        equals: true,
      }),
    ).not.toThrow()
  })
})

describe('finally', () => {
  it('adds the key after uses and removes it again', () => {
    const flow = expectClean(setFinally(load(), 'write', true))
    expect(changedLines(demo, flow.text)).toEqual({
      removed: [],
      added: ['    finally: true'],
    })
    expect(flow.definition?.steps).toContainEqual(
      expect.objectContaining({ id: 'write', finally: true }),
    )
    expect(flow.graph.isFinally('write')).toBe(true)
    expect(setFinally(flow, 'write', false).text).toBe(demo)
  })

  it('keeps comments and leaves an unmarked step alone', () => {
    const flow = expectClean(setFinally(load(), 'write', true))
    expect(comments(flow.text)).toEqual(comments(demo))
    expect(setFinally(load(), 'schema', false).text).toBe(demo)
  })

  it('refuses to make a step finally while another step waits for it', () => {
    expect(() => setFinally(load(), 'fetch', true)).toThrow(
      /only finally steps/,
    )
    const flow = expectClean(
      addStep(setFinally(load(), 'write', true), {
        id: 'sink',
        kind: 'go',
        uses: 'a.b',
      }),
    )
    expect(() => connect(flow, { from: 'write', to: 'sink' })).toThrow(
      /cannot wait for finally step "write"/,
    )
    const marked = expectClean(setFinally(flow, 'sink', true))
    expect(
      connect(marked, { from: 'write', to: 'sink' }).graph.dependencies('sink'),
    ).toEqual(['write'])
  })

  it('refuses to unmark a step that waits for a finally step', () => {
    const text = replaceOnce(
      replaceOnce(
        demo,
        '    after: [schema]\n',
        '    after: [schema]\n    finally: true\n',
      ),
      '  - id: schema\n',
      '  - id: schema\n    finally: true\n',
    )
    expect(() => setFinally(loadFlow(text), 'write', false)).toThrow(
      /only finally steps/,
    )
  })

  it('refuses a step that does not exist', () => {
    expect(() => setFinally(load(), 'nope', true)).toThrow(/no step/)
  })
})

describe('retry, timeout, resources, concurrency, description', () => {
  it('changes retry in place and removes it', () => {
    const flow = expectClean(
      setRetry(load(), 'fetch', { maxAttempts: 5, backoffSeconds: 60 }),
    )
    expect(changedLines(demo, flow.text)).toEqual({
      removed: ['    retry: {maxAttempts: 3, backoffSeconds: 60}'],
      added: ['    retry: {maxAttempts: 5, backoffSeconds: 60}'],
    })
    expect(setRetry(flow, 'fetch', null).text).toBe(
      replaceOnce(
        demo,
        '    retry: {maxAttempts: 3, backoffSeconds: 60}\n',
        '',
      ),
    )
  })

  it('adds retry after the keys that precede it', () => {
    const flow = expectClean(
      setRetry(load(), 'schema', { maxAttempts: 2, backoffSeconds: 30 }),
    )
    expect(changedLines(demo, flow.text).added).toEqual([
      '    retry: {maxAttempts: 2, backoffSeconds: 30}',
    ])
    expect(flow.text).toContain(
      '    with: {records: "${steps.fetch.outputs.records}"}\n    retry: {maxAttempts: 2, backoffSeconds: 30}\n',
    )
  })

  it('sets, changes and removes timeoutSeconds', () => {
    const flow = expectClean(setTimeoutSeconds(load(), 'fetch', 1800))
    expect(changedLines(demo, flow.text).added).toEqual([
      '    timeoutSeconds: 1800',
    ])
    expect(flow.text).toContain(
      '    retry: {maxAttempts: 3, backoffSeconds: 60}\n    timeoutSeconds: 1800\n',
    )
    const changed = expectClean(setTimeoutSeconds(flow, 'fetch', 900))
    expect(changedLines(flow.text, changed.text)).toEqual({
      removed: ['    timeoutSeconds: 1800'],
      added: ['    timeoutSeconds: 900'],
    })
    expect(setTimeoutSeconds(changed, 'fetch', null).text).toBe(demo)
  })

  it('sets resources key by key', () => {
    const flow = expectClean(setResources(load(), 'schema', { memoryMB: 1024 }))
    expect(changedLines(demo, flow.text).added).toEqual([
      '    resources: {memoryMB: 1024}',
    ])
    const more = expectClean(
      setResources(flow, 'schema', { memoryMB: 1024, cpuSeconds: 600 }),
    )
    expect(changedLines(flow.text, more.text)).toEqual({
      removed: ['    resources: {memoryMB: 1024}'],
      added: ['    resources: {memoryMB: 1024, cpuSeconds: 600}'],
    })
    expect(setResources(more, 'schema', { cpuSeconds: 600 }).text).toContain(
      'resources: {cpuSeconds: 600}',
    )
    expect(setResources(more, 'schema', null).text).toBe(demo)
  })

  it.each([
    [
      'timeout 0',
      (f: ReturnType<typeof load>) => setTimeoutSeconds(f, 'fetch', 0),
    ],
    [
      'timeout 21601',
      (f: ReturnType<typeof load>) => setTimeoutSeconds(f, 'fetch', 21601),
    ],
    [
      'timeout 1.5',
      (f: ReturnType<typeof load>) => setTimeoutSeconds(f, 'fetch', 1.5),
    ],
    [
      'attempts 11',
      (f: ReturnType<typeof load>) =>
        setRetry(f, 'fetch', { maxAttempts: 11, backoffSeconds: 1 }),
    ],
    [
      'backoff -1',
      (f: ReturnType<typeof load>) =>
        setRetry(f, 'fetch', { maxAttempts: 1, backoffSeconds: -1 }),
    ],
    [
      'memory 8',
      (f: ReturnType<typeof load>) => setResources(f, 'fetch', { memoryMB: 8 }),
    ],
    [
      'runs 300',
      (f: ReturnType<typeof load>) => setConcurrency(f, { runs: 300 }),
    ],
  ])('refuses %s', (_name, edit) => {
    expect(() => edit(load())).toThrow(/must be/)
  })

  it('changes concurrency and the description', () => {
    const flow = expectClean(setConcurrency(load(), { runs: 2, steps: 4 }))
    expect(changedLines(demo, flow.text)).toEqual({
      removed: ['concurrency: {runs: 4, steps: 4}'],
      added: ['concurrency: {runs: 2, steps: 4}'],
    })
    expect(setConcurrency(flow, null).text).toBe(
      replaceOnce(demo, 'concurrency: {runs: 4, steps: 4}\n', ''),
    )
    const none = loadFlow(
      replaceOnce(demo, 'concurrency: {runs: 4, steps: 4}\n', ''),
    )
    expect(setConcurrency(none, { runs: 4, steps: 4 }).text).toBe(demo)
    expect(setDescription(load(), 'Another text').text).toBe(
      replaceOnce(demo, 'description: Demo flow.', 'description: Another text'),
    )
    expect(setDescription(load(), null).text).toBe(
      replaceOnce(demo, 'description: Demo flow.\n', ''),
    )
  })

  it('works on the real bundle flows', () => {
    const content = bundleFlows.find((v) => v.name === 'content')!
    const flow = loadFlow(content.text)
    const next = expectClean(
      setRetry(flow, 'fetch', { maxAttempts: 4, backoffSeconds: 60 }),
    )
    expect(changedLines(content.text, next.text)).toEqual({
      removed: ['    retry: {maxAttempts: 3, backoffSeconds: 60}'],
      added: ['    retry: {maxAttempts: 4, backoffSeconds: 60}'],
    })
    expect(comments(next.text)).toEqual(comments(content.text))
  })
})

describe('params', () => {
  it('adds a param as one flow line under the existing ones', () => {
    const flow = expectClean(
      setParam(load(), 'sources', {
        type: 'list',
        default: ['Geo', 'LatLon'],
        description: 'Geometry sources, first match wins.',
      }),
    )
    expect(changedLines(demo, flow.text)).toEqual({
      removed: [],
      added: [
        '  sources: {type: list, default: [Geo, LatLon], description: "Geometry sources, first match wins."}',
      ],
    })
    const params = flow.definition?.params as Record<
      string,
      { default: unknown }
    >
    expect(params.sources!.default).toEqual(['Geo', 'LatLon'])
  })

  it('creates the params block before steps', () => {
    const text = replaceOnce(
      demo,
      '  pageSize: {type: integer, default: 200, description: Records per page.}   # page size\n',
      '',
    ).replace('params:\n', '')
    const flow = expectClean(
      setParam(loadFlow(text), 'pageSize', { type: 'integer', default: 200 }),
    )
    expect(flow.text).toContain(
      'concurrency: {runs: 4, steps: 4}\nparams:\n  pageSize: {type: integer, default: 200}\nsteps:\n',
    )
  })

  it('edits a param keeping the comment on its line', () => {
    const flow = expectClean(
      setParam(load(), 'pageSize', {
        type: 'integer',
        default: 500,
        description: 'Records per page.',
      }),
    )
    expect(changedLines(demo, flow.text)).toEqual({
      removed: [
        '  pageSize: {type: integer, default: 200, description: Records per page.}   # page size',
      ],
      added: [
        '  pageSize: {type: integer, default: 500, description: Records per page.}   # page size',
      ],
    })
    const required = expectClean(
      setParam(load(), 'pageSize', { type: 'integer' }),
    )
    expect(required.text).toContain('pageSize: {type: integer}   # page size')
  })

  it('writes a long param as a block and a default of every type', () => {
    const flow = expectClean(
      setParam(load(), 'openapiURL', {
        type: 'string',
        default: 'https://tourism.api.opendatahub.com/swagger/v1/swagger.json',
        description:
          'OpenAPI document the field descriptions come from, one per distribution.',
      }),
    )
    expect(flow.text).toContain(
      '  openapiURL:\n    type: string\n    default: https://tourism.api.opendatahub.com/swagger/v1/swagger.json\n',
    )
    for (const [type, value] of [
      ['boolean', true],
      ['number', 0.5],
      ['object', { a: 1 }],
    ] as const) {
      const next = expectClean(setParam(load(), 'p', { type, default: value }))
      const params = next.definition?.params as Record<
        string,
        { default: unknown }
      >
      expect(params.p!.default).toEqual(value)
    }
  })

  it('removes a param and the params key with the last one', () => {
    const flow = expectClean(removeParam(load(), 'pageSize'))
    expect(changedLines(demo, flow.text).removed).toEqual([
      'params:',
      '  pageSize: {type: integer, default: 200, description: Records per page.}   # page size',
    ])
    expect(flow.definition?.params).toBeUndefined()
  })

  it('renames a param with its references', () => {
    const flow = expectClean(renameParam(load(), 'pageSize', 'size'))
    expect(flow.text).toBe(
      demo
        .replace('  pageSize: {type', '  size: {type')
        .replace('${params.pageSize}', '${params.size}'),
    )
  })

  it.each([
    ['a file type', 'x', { type: 'file' }],
    ['a bad name', '1x', { type: 'string' }],
    ['a default of the wrong type', 'x', { type: 'integer', default: 'a' }],
    ['a fractional integer', 'x', { type: 'integer', default: 1.5 }],
    ['an enum value of the wrong type', 'x', { type: 'string', enum: [1] }],
    [
      'a default outside the enum',
      'x',
      { type: 'string', default: 'c', enum: ['a', 'b'] },
    ],
  ])('refuses %s', (_name, name, spec) => {
    expect(() => setParam(load(), name, spec as never)).toThrow(FlowEditError)
  })

  it('refuses an unknown param and a clashing rename', () => {
    expect(() => removeParam(load(), 'nope')).toThrow(/no param/)
    expect(() => renameParam(load(), 'nope', 'x')).toThrow(/no param/)
    const two = setParam(load(), 'other', { type: 'string' })
    expect(() => renameParam(two, 'other', 'pageSize')).toThrow(
      /already has a param/,
    )
  })
})

describe('comment preservation', () => {
  it('keeps every comment through a sequence of edits that leave their lines alone', () => {
    let flow = load()
    flow = setRetry(flow, 'schema', { maxAttempts: 2, backoffSeconds: 30 })
    flow = setTimeoutSeconds(flow, 'write', 300)
    flow = setConcurrency(flow, { runs: 1, steps: 2 })
    flow = setParam(flow, 'extra', { type: 'string' })
    flow = setConditions(flow, 'schema', 'when', [
      { field: 'run.force', equals: false },
    ])
    expectClean(flow)
    expect(comments(flow.text)).toEqual(comments(demo))
  })

  it('keeps the comments of every valid vector through a retry edit', () => {
    for (const vector of [...validVectors, ...bundleFlows]) {
      const flow = loadFlow(vector.text)
      const id = flow.graph.steps[0]
      const next = expectClean(setTimeoutSeconds(flow, id!, 777))
      expect(comments(next.text)).toEqual(comments(vector.text))
      const steps = flow.definition?.steps as { timeoutSeconds?: number }[]
      if (steps[0]!.timeoutSeconds === undefined) {
        expect(setTimeoutSeconds(next, id!, null).text).toBe(vector.text)
      }
    }
  })
})

describe('slice', () => {
  it('writes the slice after the target and removes it again', () => {
    const withSlice = setSlice(load(), 'content')
    expect(withSlice.definition?.slice).toBe('content')
    const keys = Object.keys(withSlice.definition!)
    expect(keys.indexOf('slice')).toBe(keys.indexOf('target') + 1)
    expect(setSlice(withSlice, null).text).toBe(load().text)
  })

  it('refuses a slice no pipeline owns', () => {
    expect(() => setSlice(load(), 'mine')).toThrow(FlowEditError)
  })
})
