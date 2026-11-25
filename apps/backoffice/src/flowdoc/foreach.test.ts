import { describe, expect, it } from 'vitest'
import { FlowEditError, loadFlow } from './document.ts'
import { setForEach } from './fields.ts'
import {
  changedLines,
  comments,
  expectClean,
} from '../../test/flows/fixtures.ts'
import { scanUses } from './graph.ts'
import { removeStep, renameStep } from './steps.ts'
import { validVectors } from '../../test/flows/vectors.ts'

const gbfs = `format: 1
name: gbfs
target: distribution
slice: gbfs
steps:
  - id: discover
    kind: builtin
    uses: gbfs.discover
    with: {url: "\${distribution.accessURL}"}
  # One download per feed.
  - id: feed
    kind: builtin
    uses: fetch.download
    forEach: {items: "\${steps.discover.outputs.feeds}", as: feed, maxParallel: 4, maxItems: 30}
    when:
      - {field: feed.name, notEquals: vehicle_status}
    with: {url: "\${feed.url}"}
  - id: read
    kind: go
    uses: gbfs.read
    with:
      feeds: \${steps.discover.outputs.feeds}
      snapshots: \${steps.feed.outputs.snapshot}
`

const load = () => loadFlow(gbfs)

describe('forEach in the document', () => {
  it('keeps the forEach of every valid vector through a parse and a save', () => {
    const vector = validVectors.find((item) => item.name === 'foreach')!
    const flow = loadFlow(vector.text)
    expect(flow.syntaxProblems).toEqual([])
    const step = (flow.definition?.steps as Record<string, unknown>[])[1]!
    expect(step.forEach).toEqual({
      items: '${steps.discover.outputs.feeds}',
      as: 'feed',
      maxParallel: 4,
      maxItems: 30,
    })
    expect(flow.text).toBe(vector.text)
  })

  it('draws an edge from the step that produces the list, named after the output', () => {
    const flow = load()
    expect(flow.graph.dependencies('feed')).toEqual(['discover'])
    expect(flow.graph.edges.filter((edge) => edge.to === 'feed')).toEqual([
      expect.objectContaining({
        from: 'discover',
        to: 'feed',
        via: 'feeds',
        path: 'steps[1].forEach.items',
      }),
    ])
    expect(flow.graph.order).toEqual(['discover', 'feed', 'read'])
    expect(
      scanUses(flow.definition)
        .filter((use) => use.kind === 'items')
        .map((use) => use.path),
    ).toEqual(['steps[1].forEach.items'])
  })

  it('follows a renamed step into the list reference', () => {
    const flow = expectClean(renameStep(load(), 'discover', 'feeds-of'))
    expect(changedLines(gbfs, flow.text).added).toContain(
      '    forEach: {items: "${steps.feeds-of.outputs.feeds}", as: feed, maxParallel: 4, maxItems: 30}',
    )
    expect(flow.graph.dependencies('feed')).toEqual(['feeds-of'])
  })

  it('removes a step together with its forEach and keeps the other comments', () => {
    const flow = expectClean(removeStep(load(), 'read'))
    expect(flow.text).toContain('forEach')
    expect(comments(flow.text)).toEqual(comments(gbfs))
  })
})

describe('setForEach', () => {
  const plain = `format: 1
name: x
target: distribution
steps:
  - id: discover
    kind: builtin
    uses: gbfs.discover
  - id: feed # downloads
    kind: builtin
    uses: fetch.download
    with: {url: "\${feed.url}"}
`

  it('adds the key before the inputs, in the order of the step', () => {
    const flow = expectClean(
      setForEach(loadFlow(plain), 'feed', {
        items: '${steps.discover.outputs.feeds}',
        as: 'feed',
      }),
    )
    expect(changedLines(plain, flow.text)).toEqual({
      removed: [],
      added: [
        '    forEach: {items: "${steps.discover.outputs.feeds}", as: feed}',
      ],
    })
    expect(flow.text.indexOf('forEach')).toBeLessThan(
      flow.text.indexOf('with:'),
    )
    expect(flow.text).toContain('# downloads')
    expect(flow.graph.dependencies('feed')).toEqual(['discover'])
  })

  it('changes one field and leaves the others as they were written', () => {
    const flow = expectClean(
      setForEach(load(), 'feed', {
        items: '${steps.discover.outputs.feeds}',
        as: 'feed',
        maxParallel: 8,
        maxItems: 30,
      }),
    )
    expect(changedLines(gbfs, flow.text)).toEqual({
      removed: [
        '    forEach: {items: "${steps.discover.outputs.feeds}", as: feed, maxParallel: 4, maxItems: 30}',
      ],
      added: [
        '    forEach: {items: "${steps.discover.outputs.feeds}", as: feed, maxParallel: 8, maxItems: 30}',
      ],
    })
  })

  it('drops the key for null', () => {
    const flow = expectClean(setForEach(load(), 'feed', null))
    expect(flow.text).not.toContain('forEach')
    expect(flow.graph.dependencies('feed')).toEqual([])
  })

  it.each([
    [
      { items: '${steps.discover.outputs.feeds}', as: 'steps' },
      /not distribution/,
    ],
    [{ items: '${steps.discover.outputs.feeds}', as: '1x' }, /as must be/],
    [
      { items: 'steps.discover.outputs.feeds', as: 'feed' },
      /exactly one reference/,
    ],
    [
      { items: '${steps.discover.outputs.feeds}-x', as: 'feed' },
      /exactly one reference/,
    ],
    [
      { items: '${steps.discover.outputs.feeds}', as: 'feed', maxParallel: 65 },
      /maxParallel must be between 1 and 64/,
    ],
    [
      { items: '${steps.discover.outputs.feeds}', as: 'feed', maxItems: 0 },
      /maxItems must be between 1 and 500/,
    ],
  ])('refuses %j', (value, message) => {
    expect(() => setForEach(load(), 'feed', value)).toThrow(message)
    expect(() => setForEach(load(), 'feed', value)).toThrow(FlowEditError)
  })

  it('refuses a list that comes from the step itself', () => {
    expect(() =>
      setForEach(load(), 'feed', {
        items: '${steps.read.outputs.stats}',
        as: 'feed',
      }),
    ).toThrow(/cycle/)
  })
})
