import { describe, expect, it } from 'vitest'
import { loadFlow } from '../../../flowdoc/index.ts'
import { connectSockets, connectSteps } from './connect.ts'
import { ConnectionRefused, buildCanvasModel } from './model.ts'
import { applySuggestions, suggestionsFor } from './suggest.ts'
import { stepTypes } from '../../../../test/canvas.ts'

const flowText = `format: 1
name: suggest
target: distribution
steps:
  - id: fetch
    kind: builtin
    uses: fetch.crawl
  - id: tiles
    kind: builtin
    uses: geo.ingest
    after: [fetch]
  - id: write
    kind: builtin
    uses: write.enhancement
    after: [fetch]
  - id: script
    kind: script
    uses: content.geometry
    after: [fetch]
`
const flow = loadFlow(flowText)

describe('what an input takes from upstream', () => {
  it('takes the output a required input is named after, when the type fits', () => {
    const model = buildCanvasModel(flow, stepTypes)
    const write = model.nodes.find((node) => node.id === 'write')!
    expect(suggestionsFor(flow, write, model.nodes)).toEqual([
      {
        input: 'records',
        ref: 'steps.fetch.outputs.records',
        step: 'fetch',
        output: 'records',
      },
    ])
  })

  it('leaves an input alone when no upstream output has the suggested name', () => {
    const model = buildCanvasModel(flow, stepTypes)
    const tiles = model.nodes.find((node) => node.id === 'tiles')!
    expect(suggestionsFor(flow, tiles, model.nodes)).toEqual([])
  })

  it('writes the references and keeps the rest of the file byte for byte', () => {
    const { flow: next, mapped } = applySuggestions(flow, stepTypes, 'write')
    expect(mapped.map((item) => item.input)).toEqual(['records'])
    expect(next.text).toContain('records: ${steps.fetch.outputs.records}')
    expect(next.text.replace(/\n {4}with:\n {6}records: .*/, '')).toBe(flowText)
  })

  it("does nothing for a script, whose inputs are the author's", () => {
    expect(applySuggestions(flow, stepTypes, 'script').flow).toBe(flow)
  })

  it('takes the nearest upstream step first', () => {
    const chained = loadFlow(`format: 1
name: chained
target: distribution
steps:
  - id: first
    kind: builtin
    uses: fetch.crawl
  - id: second
    kind: builtin
    uses: fetch.crawl
    after: [first]
  - id: write
    kind: builtin
    uses: write.enhancement
    after: [second]
`)
    const { mapped } = applySuggestions(chained, stepTypes, 'write')
    expect(mapped[0]!.step).toBe('second')
  })
})

describe('connecting two steps', () => {
  it('makes the step wait and fills what its type suggests', () => {
    const unwired = loadFlow(
      flowText
        .replace('    after: [fetch]\n  - id: script', '  - id: script')
        .replace(
          '  - id: write\n    kind: builtin\n    uses: write.enhancement\n    after: [fetch]\n',
          '  - id: write\n    kind: builtin\n    uses: write.enhancement\n',
        ),
    )
    const model = buildCanvasModel(unwired, stepTypes)
    const { flow: next, mapped } = connectSteps(
      unwired,
      model,
      stepTypes,
      'fetch',
      'write',
    )
    expect(mapped).toEqual(['records'])
    expect(next.graph.dependencies('write')).toEqual(['fetch'])
  })

  it('sends one output into one input', () => {
    const model = buildCanvasModel(flow, stepTypes)
    const next = connectSockets(
      flow,
      model,
      'fetch',
      'records',
      'tiles',
      'features',
    )
    expect(next.text).toContain('features: ${steps.fetch.outputs.records}')
  })

  it('refuses sockets of different types', () => {
    const model = buildCanvasModel(flow, stepTypes)
    expect(() =>
      connectSockets(flow, model, 'fetch', 'changed', 'tiles', 'features'),
    ).toThrow(ConnectionRefused)
  })
})
