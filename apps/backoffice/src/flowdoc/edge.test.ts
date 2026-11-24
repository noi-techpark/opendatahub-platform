import { describe, expect, it } from 'vitest'
import { loadFlow, locate } from './document.ts'
import { connect, removeInput, setInput } from './connections.ts'
import { setRetry } from './fields.ts'
import { addStep, removeStep, renameStep } from './steps.ts'
import { setConditions } from './conditions.ts'
import { changedLines, expectClean } from '../../test/flows/fixtures.ts'

const head = 'format: 1\nname: a\ntarget: distribution\n'

describe('formatting the author chose', () => {
  it('edits a list whose dashes are not indented', () => {
    const text = `${head}steps:\n- id: one\n  kind: go\n  uses: a.b\n- id: two\n  kind: go\n  uses: a.c\n  with:\n    x: \${steps.one.outputs.y}\n`
    const flow = expectClean(
      addStep(loadFlow(text), {
        id: 'three',
        kind: 'go',
        uses: 'a.d',
        with: { z: '${steps.two.outputs.q}' },
      }),
    )
    expect(flow.text).toBe(
      text +
        '- id: three\n  kind: go\n  uses: a.d\n  with:\n    z: ${steps.two.outputs.q}\n',
    )
    expect(removeStep(flow, 'three').text).toBe(text)
  })

  it('adds to an empty flow mapping and a flow mapping over several lines', () => {
    const empty = `${head}steps:\n  - id: one\n    kind: go\n    uses: a.b\n    with: {}\n`
    const filled = expectClean(
      setInput(loadFlow(empty), 'one', 'x', { literal: 1 }),
    )
    expect(filled.text).toContain('    with: {x: 1}\n')

    const multi = `${head}steps:\n  - id: one\n    kind: go\n    uses: a.b\n    with: {\n      a: 1,\n      b: "\${params.p}"\n    }\n`
    const next = expectClean(
      setInput(loadFlow(multi), 'one', 'c', { literal: 'v' }),
    )
    expect(changedLines(multi, next.text)).toEqual({
      removed: ['      b: "${params.p}"'],
      added: ['      b: "${params.p}", c: v'],
    })
    const swapped = expectClean(
      setInput(loadFlow(multi), 'one', 'a', { literal: 2 }),
    )
    expect(changedLines(multi, swapped.text)).toEqual({
      removed: ['      a: 1,'],
      added: ['      a: 2,'],
    })
  })

  it('removes the first, a middle and the last key of a flow mapping', () => {
    const text = `${head}steps:\n  - id: one\n    kind: go\n    uses: a.b\n    with: {a: 1, b: 2, c: 3}\n`
    const run = (key: string) => removeInput(loadFlow(text), 'one', key).text
    expect(run('a')).toBe(text.replace('{a: 1, b: 2, c: 3}', '{b: 2, c: 3}'))
    expect(run('b')).toBe(text.replace('{a: 1, b: 2, c: 3}', '{a: 1, c: 3}'))
    expect(run('c')).toBe(text.replace('{a: 1, b: 2, c: 3}', '{a: 1, b: 2}'))
  })

  it('removes a with block that sits on the dash line', () => {
    const text = `${head}steps:\n  - with: {a: 1}\n    id: one\n    kind: go\n    uses: a.b\n`
    const flow = expectClean(removeInput(loadFlow(text), 'one', 'a'))
    expect(flow.text).toBe(
      `${head}steps:\n  - id: one\n    kind: go\n    uses: a.b\n`,
    )
  })

  it('writes block scalars and quoted text as the YAML needs', () => {
    const text = `${head}steps:\n  - id: one\n    kind: go\n    uses: a.b\n    with:\n      a: 1\n`
    const flow = expectClean(
      setInput(loadFlow(text), 'one', 'note', {
        literal: 'line one\nline two',
      }),
    )
    expect(flow.definition?.steps).toEqual([
      {
        id: 'one',
        kind: 'go',
        uses: 'a.b',
        with: { a: 1, note: 'line one\nline two' },
      },
    ])
    const colon = expectClean(
      setInput(loadFlow(text), 'one', 'n', { literal: 'a: b #c' }),
    )
    const steps = colon.definition?.steps as { with: { n: string } }[]
    expect(steps[0]!.with.n).toBe('a: b #c')
  })

  it('edits documents with CRLF line ends without mixing line ends', () => {
    const text =
      `${head}steps:\n  - id: one\n    kind: go\n    uses: a.b\n  - id: two\n    kind: go\n    uses: a.c\n`.replace(
        /\n/g,
        '\r\n',
      )
    let flow = loadFlow(text)
    flow = connect(flow, { from: 'one', to: 'two', input: 'x', output: 'y' })
    flow = setRetry(flow, 'two', { maxAttempts: 2, backoffSeconds: 5 })
    flow = renameStep(flow, 'one', 'first')
    flow = addStep(flow, { id: 'three', kind: 'go', uses: 'a.d' })
    flow = removeStep(flow, 'three')
    expectClean(flow)
    expect(flow.text.replace(/\r\n/g, '')).not.toContain('\n')
    expect(flow.text).toContain('x: ${steps.first.outputs.y}\r\n')
  })

  it('keeps the comment above a step that stays and the blank line grouping', () => {
    const text = `${head}steps:\n  - id: one\n    kind: go\n    uses: a.b\n\n  # group two\n  - id: two\n    kind: go\n    uses: a.c\n\n  # group three\n  - id: three\n    kind: go\n    uses: a.d\n`
    const flow = expectClean(removeStep(loadFlow(text), 'two'))
    expect(flow.text).toBe(
      `${head}steps:\n  - id: one\n    kind: go\n    uses: a.b\n\n  # group three\n  - id: three\n    kind: go\n    uses: a.d\n`,
    )
    const last = expectClean(removeStep(loadFlow(text), 'three'))
    expect(last.text).toBe(
      `${head}steps:\n  - id: one\n    kind: go\n    uses: a.b\n\n  # group two\n  - id: two\n    kind: go\n    uses: a.c\n`,
    )
  })

  it('refuses to edit around anchors and keeps the text', () => {
    const text = `${head}params:\n  p: &p {type: string}\nsteps:\n  - id: one\n    kind: go\n    uses: a.b\n`
    expect(() => setRetry(loadFlow(text), 'one', null)).toThrow(/anchors/)
  })

  it('blocks a replacement that would swallow a comment on the key line', () => {
    const text = `${head}steps:\n  - id: one\n    kind: go\n    uses: a.b\n    retry:   # why\n      maxAttempts: 2\n      backoffSeconds: 5\n`
    const flow = expectClean(
      setRetry(loadFlow(text), 'one', { maxAttempts: 3, backoffSeconds: 5 }),
    )
    expect(changedLines(text, flow.text)).toEqual({
      removed: ['      maxAttempts: 2'],
      added: ['      maxAttempts: 3'],
    })
  })

  it('writes a list-valued input as a flow list and a condition over a list of strings', () => {
    const text = `${head}steps:\n  - id: one\n    kind: go\n    uses: a.b\n    with:\n      a: 1\n`
    const flow = expectClean(
      setInput(loadFlow(text), 'one', 'sources', {
        literal: ['Geo', 'GpsInfo', '${params.x}'],
      }),
    )
    expect(flow.text).toContain(
      '      sources: [Geo, GpsInfo, "${params.x}"]\n',
    )
    const withCondition = expectClean(
      setConditions(loadFlow(text), 'one', 'when', [
        { field: 'feed.name', in: ['station_information', 'vehicle_status'] },
      ]),
    )
    expect(withCondition.text).toContain(
      '    when:\n      - {field: feed.name, in: [station_information, vehicle_status]}\n',
    )
  })
})

describe('locate', () => {
  it('gives the line and column of a node', () => {
    const text = `${head}steps:\n  - id: one\n    kind: go\n    uses: a.b\n`
    const flow = loadFlow(text)
    expect(locate(flow, ['steps', 0, 'uses'])).toEqual({ line: 7, column: 11 })
    expect(locate(flow, ['steps', 4])).toBeNull()
  })

  it('does not change the document it is asked about', () => {
    const text = `${head}steps:\n  - id: one\n    kind: go\n    uses: a.b\n`
    const flow = loadFlow(text)
    renameStep(flow, 'one', 'two')
    expect(flow.text).toBe(text)
  })
})
