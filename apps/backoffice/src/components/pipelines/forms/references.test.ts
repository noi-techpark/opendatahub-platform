import { describe, expect, it } from 'vitest'
import { loadFlow } from '../../../flowdoc/index.ts'
import {
  acceptedBy,
  groupCandidates,
  referenceCandidates,
  typeAccepts,
} from './references.ts'
import { flowText, stepTypes } from '../../../../test/forms.ts'

const flow = loadFlow(flowText)

function paths(
  stepId: string,
  options?: { includeSelf?: boolean },
  expected?: Parameters<typeof acceptedBy>[1],
) {
  return acceptedBy(
    referenceCandidates(flow, stepId, stepTypes, options),
    expected,
  ).map((candidate) => candidate.path)
}

describe('type matching', () => {
  it('accepts the same type, an integer where a number is wanted, and any untyped value', () => {
    expect(typeAccepts('list', 'list')).toBe(true)
    expect(typeAccepts('number', 'integer')).toBe(true)
    expect(typeAccepts('integer', 'number')).toBe(false)
    expect(typeAccepts('string', 'list')).toBe(false)
    expect(typeAccepts('file', 'any')).toBe(true)
    expect(typeAccepts(undefined, 'object')).toBe(true)
  })
})

describe('what a step can reference', () => {
  it('lists the outputs of its ancestors, then other steps that can still connect', () => {
    const candidates = referenceCandidates(flow, 'write', stepTypes)
    const steps = candidates.filter((item) => item.path.startsWith('steps.'))
    expect(steps.map((item) => [item.path, item.group])).toEqual([
      ['steps.fetch.outputs.records', 'upstream'],
      ['steps.fetch.outputs.changed', 'upstream'],
      ['steps.fetch.outputs.sourceVersion', 'upstream'],
      ['steps.schema.outputs.schema', 'upstream'],
      ['steps.schema.outputs.recordCount', 'upstream'],
      ['steps.geometry.outputs.features', 'other'],
      ['steps.geometry.outputs.stats', 'other'],
    ])
  })

  it('reads the outputs of a script step from its declaration', () => {
    const types = Object.fromEntries(
      referenceCandidates(flow, 'write', stepTypes).map((item) => [
        item.path,
        item.type,
      ]),
    )
    expect(types['steps.geometry.outputs.features']).toBe('file')
    expect(types['steps.geometry.outputs.stats']).toBe('object')
  })

  it('never offers a step downstream of the one being edited, nor the step itself', () => {
    expect(paths('fetch').filter((path) => path.startsWith('steps.'))).toEqual([
      'steps.geometry.outputs.features',
      'steps.geometry.outputs.stats',
    ])
  })

  it('offers its own outputs only where they exist, as in stopIf', () => {
    expect(paths('write', { includeSelf: true })).toContain(
      'steps.write.outputs.written',
    )
    expect(paths('write')).not.toContain('steps.write.outputs.written')
  })

  it('keeps only the values of the expected type', () => {
    expect(paths('write', undefined, 'integer')).toEqual([
      'steps.schema.outputs.recordCount',
      'params.pageSize',
    ])
    expect(paths('write', undefined, 'list')).toEqual([
      'steps.fetch.outputs.records',
      'params.feeds',
    ])
    expect(paths('write', undefined, 'file')).toEqual([
      'steps.geometry.outputs.features',
    ])
  })

  it('offers an integer to a number input', () => {
    expect(paths('write', undefined, 'number')).toContain('params.pageSize')
  })

  it('leaves the outputs of a finally step to the finally steps', () => {
    const marked = loadFlow(
      flowText.replace(
        '    uses: catalog.enhancement\n',
        '    uses: catalog.enhancement\n    finally: true\n',
      ),
    )
    const written = (id: string) =>
      referenceCandidates(marked, id, stepTypes)
        .filter((item) => item.path.startsWith('steps.write.'))
        .map((item) => item.path)
    expect(written('geometry')).toEqual([])
    const sibling = loadFlow(
      marked.text.replace(
        '  - id: write\n',
        '  - id: report\n    kind: builtin\n    uses: catalog.enhancement\n    finally: true\n  - id: write\n',
      ),
    )
    expect(
      referenceCandidates(sibling, 'report', stepTypes).some((item) =>
        item.path.startsWith('steps.write.'),
      ),
    ).toBe(true)
  })

  it('offers run.outcome only when asked, for the when of a finally step', () => {
    const outcome = (includeOutcome?: boolean) =>
      referenceCandidates(flow, 'write', stepTypes, { includeOutcome }).find(
        (item) => item.path === 'run.outcome',
      )
    expect(outcome()).toBeUndefined()
    expect(outcome(true)).toMatchObject({
      type: 'string',
      group: 'run',
      choices: ['succeeded', 'failed', 'stopped'],
    })
  })

  it('offers params with their choices, the distribution and the run', () => {
    const all = referenceCandidates(flow, 'write', stepTypes)
    expect(all.find((item) => item.path === 'params.pageSize')?.type).toBe(
      'integer',
    )
    expect(
      all.find((item) => item.path === 'distribution.nature')?.choices,
    ).toEqual(['static', 'realtime', 'archive'])
    expect(all.find((item) => item.path === 'distribution.entity')?.type).toBe(
      'string',
    )
    expect(all.some((item) => item.path === 'dataset.id')).toBe(true)
    expect(all.find((item) => item.path === 'run.force')?.type).toBe('boolean')
  })

  it('leaves out the distribution in a flow that targets a dataset', () => {
    const dataset = loadFlow(
      flowText.replace('target: distribution', 'target: dataset'),
    )
    const found = referenceCandidates(dataset, 'write', stepTypes).map(
      (item) => item.path,
    )
    expect(found.some((path) => path.startsWith('distribution.'))).toBe(false)
    expect(found).toContain('dataset.id')
  })

  it('groups the candidates in a fixed order with headings', () => {
    const groups = groupCandidates(
      referenceCandidates(flow, 'write', stepTypes),
      (key) => key,
    )
    expect(groups.map((group) => group.label)).toEqual([
      'backoffice.pipelines.forms.refGroup.upstream',
      'backoffice.pipelines.forms.refGroup.other',
      'backoffice.pipelines.forms.refGroup.params',
      'backoffice.pipelines.forms.refGroup.distribution',
      'backoffice.pipelines.forms.refGroup.dataset',
      'backoffice.pipelines.forms.refGroup.run',
    ])
  })
})
