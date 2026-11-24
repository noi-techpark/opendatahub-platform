import { describe, expect, it } from 'vitest'
import { FlowEditError, loadFlow } from './document.ts'
import {
  connect,
  connectionProblem,
  disconnect,
  listReferences,
  removeInput,
  setInput,
} from './connections.ts'
import { addStep } from './steps.ts'
import {
  changedLines,
  demo,
  expectClean,
  load,
  replaceOnce,
} from '../../test/flows/fixtures.ts'
import { bundleFlows, validVectors } from '../../test/flows/vectors.ts'

describe('setInput', () => {
  it('adds a reference to a block with as one new line', () => {
    const flow = expectClean(
      setInput(load(), 'write', 'preview', {
        ref: 'steps.schema.outputs.preview',
      }),
    )
    expect(changedLines(demo, flow.text)).toEqual({
      removed: [],
      added: ['      preview: ${steps.schema.outputs.preview}'],
    })
    expect(flow.definition?.steps).toBeDefined()
  })

  it('quotes a reference added to a flow mapping', () => {
    const flow = expectClean(
      setInput(load(), 'schema', 'descriptions', {
        ref: 'steps.fetch.outputs.descriptions',
      }),
    )
    expect(changedLines(demo, flow.text)).toEqual({
      removed: ['    with: {records: "${steps.fetch.outputs.records}"}'],
      added: [
        '    with: {records: "${steps.fetch.outputs.records}", descriptions: "${steps.fetch.outputs.descriptions}"}',
      ],
    })
    const steps = flow.definition?.steps as { with: Record<string, string> }[]
    expect(steps[1]!.with.descriptions).toBe(
      '${steps.fetch.outputs.descriptions}',
    )
  })

  it('replaces a value in place and quotes text that needs it in flow style', () => {
    const flow = expectClean(
      setInput(load(), 'schema', 'records', { literal: 'a, b: c' }),
    )
    expect(changedLines(demo, flow.text)).toEqual({
      removed: ['    with: {records: "${steps.fetch.outputs.records}"}'],
      added: ['    with: {records: "a, b: c"}'],
    })
  })

  it('keeps a plain reference plain in a block and swaps only that line', () => {
    const flow = expectClean(
      setInput(load(), 'write', 'recordCount', {
        ref: 'steps.fetch.outputs.count',
      }),
    )
    expect(changedLines(demo, flow.text)).toEqual({
      removed: ['      recordCount: ${steps.schema.outputs.recordCount}'],
      added: ['      recordCount: ${steps.fetch.outputs.count}'],
    })
  })

  it('writes typed literals', () => {
    const flow = expectClean(
      setInput(load(), 'write', 'flags', { literal: { a: 1, b: ['x', true] } }),
    )
    expect(flow.text).toContain('      flags: {a: 1, b: [x, true]}\n')
    const text = expectClean(
      setInput(load(), 'write', 'count', { literal: 3 }),
    ).text
    expect(text).toContain('      count: 3\n')
    expect(
      expectClean(setInput(load(), 'write', 'code', { literal: '200' })).text,
    ).toContain('      code: "200"\n')
  })

  it('creates the with mapping after the uses of a step that has none', () => {
    const flow = expectClean(
      addStep(load(), { id: 'probe', kind: 'builtin', uses: 'probe.http' }),
    )
    const next = expectClean(
      setInput(flow, 'probe', 'url', { ref: 'distribution.accessURL' }),
    )
    expect(changedLines(flow.text, next.text)).toEqual({
      removed: [],
      added: ['    with:', '      url: ${distribution.accessURL}'],
    })
  })

  it('creates the key where the key order puts it, before after and retry', () => {
    const text = replaceOnce(
      demo,
      '  - id: write\n    kind: builtin\n    uses: catalog.enhancement\n    after: [schema]\n    when:\n      - {field: distribution.nature, notIn: [realtime]}\n    with:\n      slice: content\n      recordCount: ${steps.schema.outputs.recordCount}\n      sourceVersion: "v-${steps.fetch.outputs.sourceVersion}"\n',
      '  - id: write\n    kind: builtin\n    uses: catalog.enhancement\n    after: [schema]\n    retry: {maxAttempts: 2, backoffSeconds: 5}\n',
    )
    const next = expectClean(
      setInput(loadFlow(text), 'write', 'slice', { literal: 'content' }),
    )
    expect(next.text).toContain(
      '    uses: catalog.enhancement\n    with:\n      slice: content\n    after: [schema]\n',
    )
  })

  it('refuses a reference that closes a loop', () => {
    expect(() =>
      setInput(load(), 'fetch', 'x', { ref: 'steps.write.outputs.y' }),
    ).toThrow(/cycle: fetch -> write -> fetch|cycle: .*fetch/)
    expect(() =>
      setInput(load(), 'fetch', 'x', { ref: 'steps.fetch.outputs.y' }),
    ).toThrow(/cycle: fetch -> fetch/)
  })

  it('refuses a malformed reference and unknown steps', () => {
    expect(() =>
      setInput(load(), 'write', 'x', { ref: 'steps..outputs' }),
    ).toThrow(FlowEditError)
    expect(() => setInput(load(), 'nope', 'x', { literal: 1 })).toThrow(
      /no step/,
    )
  })
})

describe('removeInput', () => {
  it('removes one input line', () => {
    const flow = expectClean(removeInput(load(), 'write', 'recordCount'))
    expect(changedLines(demo, flow.text)).toEqual({
      removed: ['      recordCount: ${steps.schema.outputs.recordCount}'],
      added: [],
    })
  })

  it('removes the with key when the last input goes', () => {
    const flow = expectClean(removeInput(load(), 'schema', 'records'))
    expect(changedLines(demo, flow.text)).toEqual({
      removed: ['    with: {records: "${steps.fetch.outputs.records}"}'],
      added: [],
    })
  })
})

describe('connect', () => {
  const withProbe = () =>
    expectClean(
      addStep(
        load(),
        { id: 'probe', kind: 'builtin', uses: 'probe.http' },
        { after: 'fetch' },
      ),
    )

  it('connects an output into an input', () => {
    const flow = expectClean(
      connect(withProbe(), {
        from: 'probe',
        to: 'write',
        input: 'ok',
        output: 'ok',
      }),
    )
    expect(flow.text).toContain('      ok: ${steps.probe.outputs.ok}\n')
    expect(flow.graph.dependencies('write')).toContain('probe')
  })

  it('connects as after, adding the key after the with block when absent', () => {
    const flow = expectClean(
      connect(withProbe(), { from: 'schema', to: 'probe' }),
    )
    expect(flow.text).toContain('    uses: probe.http\n    after: [schema]\n')
    expect(flow.graph.dependencies('probe')).toEqual(['schema'])
  })

  it('extends an existing flow list and an existing block list', () => {
    const flow = expectClean(
      connect(withProbe(), { from: 'probe', to: 'write' }),
    )
    expect(flow.text).toContain('    after: [schema, probe]\n')
    const block = loadFlow(
      replaceOnce(
        demo,
        '    after: [schema]\n',
        '    after:\n      - schema\n',
      ),
    )
    const next = expectClean(
      connect(
        addStep(
          block,
          { id: 'probe', kind: 'go', uses: 'a.b' },
          { after: 'fetch' },
        ),
        { from: 'probe', to: 'write' },
      ),
    )
    expect(next.text).toContain('    after:\n      - schema\n      - probe\n')
  })

  it('does nothing when the dependency already exists', () => {
    const flow = load()
    expect(connect(flow, { from: 'fetch', to: 'schema' })).toBe(flow)
  })

  it('refuses a connection that closes a loop and names the cycle', () => {
    expect(() => connect(load(), { from: 'write', to: 'schema' })).toThrow(
      'cycle: schema -> write -> schema',
    )
    expect(
      connectionProblem(load(), {
        from: 'write',
        to: 'fetch',
        input: 'x',
        output: 'y',
      }),
    ).toMatch(/^cycle: /)
    expect(connectionProblem(load(), { from: 'fetch', to: 'write' })).toBeNull()
    expect(() => connect(load(), { from: 'schema', to: 'schema' })).toThrow(
      /cycle: schema -> schema/,
    )
  })

  it('needs the output name for an input connection', () => {
    expect(() =>
      connect(load(), { from: 'fetch', to: 'write', input: 'x' }),
    ).toThrow(/output name/)
  })
})

describe('disconnect', () => {
  it('removes the after entry and the inputs that are plain references', () => {
    const flow = expectClean(
      disconnect(load(), { from: 'schema', to: 'write' }),
    )
    expect(changedLines(demo, flow.text).removed).toEqual([
      '    after: [schema]',
      '    when:',
      '      - {field: distribution.nature, notIn: [realtime]}',
      '    with:',
      '      slice: content',
      '      recordCount: ${steps.schema.outputs.recordCount}',
    ])
    expect(flow.graph.dependencies('write')).toEqual(['fetch'])
  })

  it('removes one named input only', () => {
    const flow = expectClean(
      disconnect(load(), { from: 'schema', to: 'write', input: 'recordCount' }),
    )
    expect(changedLines(demo, flow.text)).toEqual({
      removed: ['      recordCount: ${steps.schema.outputs.recordCount}'],
      added: [],
    })
    expect(flow.graph.dependencies('write')).toEqual(['fetch', 'schema'])
  })

  it('reports a dependency that a condition or text still holds', () => {
    expect(() => disconnect(load(), { from: 'fetch', to: 'write' })).toThrow(
      /still depends on "fetch" at steps\[2\]\.with\.sourceVersion/,
    )
    expect(() =>
      disconnect(load(), {
        from: 'fetch',
        to: 'write',
        input: 'sourceVersion',
      }),
    ).toThrow(/more than a plain reference/)
  })

  it('is a no-op when there is no such dependency', () => {
    const flow = load()
    expect(disconnect(flow, { from: 'write', to: 'fetch' }).text).toBe(
      flow.text,
    )
  })
})

describe('listReferences', () => {
  it('lists every reference with its step and path', () => {
    const refs = listReferences(load())
    expect(refs).toContainEqual({
      stepId: 'write',
      path: 'steps[2].with.recordCount',
      kind: 'with',
      input: 'recordCount',
      ref: { parts: ['steps', 'schema', 'outputs', 'recordCount'] },
    })
    expect(refs.filter((ref) => ref.stepId === 'fetch')).toHaveLength(3)
  })
})

describe('connect and disconnect round trip', () => {
  it('restores the text on every valid vector', () => {
    for (const vector of [...validVectors, ...bundleFlows]) {
      const flow = loadFlow(vector.text)
      for (const id of flow.graph.steps) {
        const probe = expectClean(
          addStep(
            flow,
            {
              id: 'zz-sink',
              kind: 'builtin',
              uses: 'a.b',
              ...(flow.graph.isFinally(id) ? { finally: true } : {}),
            },
            { after: flow.graph.steps[0] },
          ),
        )
        const linked = expectClean(connect(probe, { from: id, to: 'zz-sink' }))
        expect(linked.graph.dependencies('zz-sink')).toContain(id)
        expect(disconnect(linked, { from: id, to: 'zz-sink' }).text).toBe(
          probe.text,
        )
        const wired = expectClean(
          connect(probe, {
            from: id,
            to: 'zz-sink',
            input: 'in',
            output: 'out',
          }),
        )
        expect(disconnect(wired, { from: id, to: 'zz-sink' }).text).toBe(
          probe.text,
        )
      }
    }
  })
})
