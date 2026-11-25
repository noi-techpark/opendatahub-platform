import { describe, expect, it } from 'vitest'
import { FlowEditError } from './document.ts'
import {
  addStep,
  removeStep,
  renameStep,
  stepLocation,
  updateStep,
} from './steps.ts'
import {
  changedLines,
  demo,
  expectClean,
  load,
  replaceOnce,
} from '../../test/flows/fixtures.ts'
import { bundleFlows, validVectors } from '../../test/flows/vectors.ts'
import { loadFlow } from './document.ts'

const tiles = {
  id: 'tiles',
  kind: 'builtin' as const,
  uses: 'geo.ingest',
  with: {
    features: '${steps.schema.outputs.features}',
    key: '${distribution.id}',
  },
  when: [{ field: 'distribution.nature', notIn: ['realtime'] }],
  retry: { maxAttempts: 2, backoffSeconds: 30 },
}

describe('addStep', () => {
  it('inserts the step after its last dependency, as new lines only', () => {
    const flow = expectClean(addStep(load(), tiles))
    expect(changedLines(demo, flow.text)).toEqual({
      removed: [],
      added: [
        '  - id: tiles',
        '    kind: builtin',
        '    uses: geo.ingest',
        '    with:',
        '      features: ${steps.schema.outputs.features}',
        '      key: ${distribution.id}',
        '    when:',
        '      - {field: distribution.nature, notIn: [realtime]}',
        '    retry: {maxAttempts: 2, backoffSeconds: 30}',
      ],
    })
    expect(flow.text.indexOf('id: tiles')).toBeGreaterThan(
      flow.text.indexOf('id: schema'),
    )
    expect(flow.text.indexOf('id: tiles')).toBeLessThan(
      flow.text.indexOf('id: write'),
    )
    expect(flow.graph.dependencies('tiles')).toEqual(['schema'])
  })

  it('appends a step without dependencies after the last step', () => {
    const flow = expectClean(
      addStep(load(), { id: 'probe', kind: 'builtin', uses: 'probe.http' }),
    )
    expect(flow.text).toBe(
      demo + '  - id: probe\n    kind: builtin\n    uses: probe.http\n',
    )
  })

  it('honours an explicit position and the dependency nearest the end', () => {
    const explicit = addStep(
      load(),
      { id: 'probe', kind: 'builtin', uses: 'probe.http' },
      { after: 'fetch' },
    )
    expect(explicit.graph.steps).toEqual(['fetch', 'probe', 'schema', 'write'])
    const late = addStep(load(), {
      id: 'join',
      kind: 'builtin',
      uses: 'catalog.enhancement',
      with: {
        a: '${steps.fetch.outputs.x}',
        b: '${steps.schema.outputs.y}',
      },
      after: ['fetch'],
    })
    expect(late.graph.steps).toEqual(['fetch', 'schema', 'join', 'write'])
  })

  it('keeps a missing final newline and CRLF line ends', () => {
    const crlf = demo.replace(/\n/g, '\r\n').trimEnd()
    const flow = expectClean(
      addStep(loadFlow(crlf), {
        id: 'probe',
        kind: 'builtin',
        uses: 'probe.http',
      }),
    )
    expect(flow.text).toBe(
      crlf + '\r\n  - id: probe\r\n    kind: builtin\r\n    uses: probe.http',
    )
    expect(flow.text.replace(/\r\n/g, '')).not.toContain('\n')
  })

  it('renders a script step with its declared outputs', () => {
    const flow = expectClean(
      addStep(load(), {
        id: 'geometry',
        kind: 'script',
        uses: 'content.geometry@4',
        name: 'Record geometry',
        with: { records: '${steps.fetch.outputs.records}' },
        outputs: {
          features: { type: 'file', description: 'One feature per record.' },
          stats: { type: 'object' },
        },
        timeoutSeconds: 900,
        resources: { memoryMB: 512, cpuSeconds: 600 },
      }),
    )
    expect(flow.definition?.steps).toHaveLength(4)
    expect(changedLines(demo, flow.text).added).toEqual([
      '  - id: geometry',
      '    name: Record geometry',
      '    kind: script',
      '    uses: content.geometry@4',
      '    with:',
      '      records: ${steps.fetch.outputs.records}',
      '    outputs:',
      '      features: {type: file, description: One feature per record.}',
      '      stats: {type: object}',
      '    timeoutSeconds: 900',
      '    resources: {memoryMB: 512, cpuSeconds: 600}',
    ])
  })

  it.each([
    ['a duplicate id', { id: 'fetch' }, 'duplicate'],
    ['an invalid id', { id: 'Bad_Id' }, 'invalid'],
    ['an unknown kind', { kind: 'python' }, 'invalid'],
    ['an empty uses', { uses: ' ' }, 'invalid'],
  ])('refuses %s', (_name, override, code) => {
    const step = { id: 'x', kind: 'builtin', uses: 'a.b', ...override } as never
    expect(() => addStep(load(), step)).toThrow(FlowEditError)
    try {
      addStep(load(), step)
    } catch (error) {
      expect((error as FlowEditError).code).toBe(code)
    }
  })

  it('writes a finally step with the key after uses', () => {
    const flow = expectClean(
      addStep(load(), {
        id: 'record',
        kind: 'builtin',
        uses: 'catalog.enhancement',
        finally: true,
        with: { slice: 'content' },
      }),
    )
    expect(changedLines(demo, flow.text).added).toEqual([
      '  - id: record',
      '    kind: builtin',
      '    uses: catalog.enhancement',
      '    finally: true',
      '    with:',
      '      slice: content',
    ])
  })

  it('refuses a step that depends on itself', () => {
    expect(() =>
      addStep(load(), {
        id: 'loop',
        kind: 'builtin',
        uses: 'a.b',
        with: { x: '${steps.loop.outputs.y}' },
      }),
    ).toThrow(/cycle: loop -> loop/)
  })

  it('refuses to edit text that does not parse', () => {
    expect(() =>
      addStep(loadFlow('format: 1\nsteps: [\n'), {
        id: 'x',
        kind: 'go',
        uses: 'a.b',
      }),
    ).toThrow(FlowEditError)
  })
})

describe('removeStep', () => {
  it('takes the step, the comment above it and every after entry naming it', () => {
    const flow = expectClean(removeStep(load(), 'schema'))
    const expected = replaceOnce(
      replaceOnce(
        demo,
        `  # Branch: schema of the records.
  - id: schema
    kind: go
    uses: records.schema
    with: {records: "\${steps.fetch.outputs.records}"}
`,
        '',
      ),
      '    after: [schema]\n',
      '',
    )
    expect(flow.text).toBe(expected)
    expect(flow.graph.steps).toEqual(['fetch', 'write'])
  })

  it('leaves no double blank line behind', () => {
    const text = replaceOnce(demo, '  - id: write\n', '\n  - id: write\n')
    const flow = expectClean(removeStep(loadFlow(text), 'schema'))
    expect(flow.text).not.toMatch(/\n\n\n/)
    expect(flow.text).toContain(
      'retry: {maxAttempts: 3, backoffSeconds: 60}\n\n  - id: write',
    )
  })

  it('leaves references to its outputs for validation to report', () => {
    const flow = removeStep(load(), 'fetch')
    expect(flow.text).toContain('${steps.fetch.outputs.records}')
  })

  it('refuses to remove the only step', () => {
    const one = replaceOnce(
      'format: 1\nname: a\ntarget: distribution\nsteps:\n  - id: a\n    kind: go\n    uses: a.b\n',
      'a.b\n',
      'a.b\n',
    )
    expect(() => removeStep(loadFlow(one), 'a')).toThrow(/at least one step/)
  })

  it('refuses an unknown step', () => {
    expect(() => removeStep(load(), 'nope')).toThrow(/no step "nope"/)
  })
})

describe('renameStep', () => {
  it('updates the id and every reference, and nothing else', () => {
    const flow = expectClean(renameStep(load(), 'fetch', 'download'))
    expect(flow.text).toBe(
      demo
        .replace('- id: fetch', '- id: download')
        .replaceAll('steps.fetch.outputs', 'steps.download.outputs'),
    )
    expect(flow.graph.edges.map((edge) => edge.from)).toContain('download')
    expect(flow.graph.has('fetch')).toBe(false)
  })

  it('updates after entries', () => {
    const flow = expectClean(renameStep(load(), 'schema', 'shape'))
    expect(flow.text).toContain('    after: [shape]')
    expect(flow.text).toContain('${steps.shape.outputs.recordCount}')
    expect(flow.text).toContain('- id: shape')
  })

  it('updates conditions, nested and interpolated references', () => {
    const text = `format: 1
name: a
target: distribution
steps:
  - id: list
    kind: go
    uses: a.b
  - id: each
    kind: go
    uses: a.c
    when:
      - {field: steps.list.outputs.stats.count, greaterThan: 0}
    stopIf:
      - {field: steps.each.outputs.done, equals: true}
    with:
      nested:
        - "x-\${steps.list.outputs.name}-\${steps.list.outputs.id}"
        - mine: \${steps.list.outputs.mine}
      other: steps.list.outputs.literal text
`
    const flow = expectClean(renameStep(loadFlow(text), 'list', 'discover'))
    expect(flow.text).toBe(
      text
        .replace('- id: list', '- id: discover')
        .replaceAll('steps.list.outputs', 'steps.discover.outputs')
        .replace(
          'other: steps.discover.outputs.literal',
          'other: steps.list.outputs.literal',
        ),
    )
  })

  it('does not touch steps whose id only starts the same', () => {
    const text = demo.replace(
      '  - id: write',
      '  - id: fetch-2\n    kind: go\n    uses: a.b\n  - id: write',
    )
    const flow = expectClean(
      renameStep(
        loadFlow(text.replace('name: demo', 'name: demo')),
        'fetch',
        'download',
      ),
    )
    expect(flow.text).toContain('- id: fetch-2')
  })

  it('refuses an existing or invalid id', () => {
    expect(() => renameStep(load(), 'fetch', 'write')).toThrow(
      /already has a step/,
    )
    expect(() => renameStep(load(), 'fetch', 'Fetch')).toThrow(/kebab-case/)
  })

  it('is a no-op for the same id', () => {
    const flow = load()
    expect(renameStep(flow, 'fetch', 'fetch')).toBe(flow)
  })

  it('renames back to the original text on every valid vector', () => {
    for (const vector of [...validVectors, ...bundleFlows]) {
      const flow = loadFlow(vector.text)
      for (const id of flow.graph.steps) {
        const renamed = expectClean(renameStep(flow, id, 'zz-renamed'))
        expect(
          renamed.graph.order?.map((step) =>
            step === 'zz-renamed' ? id : step,
          ),
        ).toEqual(flow.graph.order)
        expect(renameStep(renamed, 'zz-renamed', id).text).toBe(vector.text)
      }
    }
  })
})

describe('add then remove', () => {
  it('restores every valid vector exactly, whatever the position', () => {
    for (const vector of [...validVectors, ...bundleFlows]) {
      const flow = loadFlow(vector.text)
      for (const id of flow.graph.steps) {
        const added = expectClean(
          addStep(
            flow,
            { id: 'zz-new', kind: 'builtin', uses: 'a.b' },
            { after: id },
          ),
        )
        expect(removeStep(added, 'zz-new').text).toBe(vector.text)
      }
    }
  })
})

describe('updateStep and stepLocation', () => {
  it('changes name, kind and uses in place', () => {
    const flow = expectClean(
      updateStep(load(), 'schema', { name: 'Schema', uses: 'records.schema2' }),
    )
    expect(changedLines(demo, flow.text)).toEqual({
      removed: ['    kind: go', '    uses: records.schema'],
      added: ['    name: Schema', '    kind: go', '    uses: records.schema2'],
    })
    const cleared = updateStep(flow, 'schema', { name: null })
    expect(cleared.text).toBe(
      demo.replace('records.schema\n', 'records.schema2\n'),
    )
  })

  it('tells which lines a step occupies', () => {
    expect(stepLocation(load(), 'schema')).toEqual({ start: 21, end: 24 })
    expect(stepLocation(load(), 'nope')).toBeNull()
  })
})
