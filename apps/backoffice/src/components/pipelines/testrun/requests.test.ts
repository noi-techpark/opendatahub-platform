import { describe, expect, it } from 'vitest'
import { loadFlow } from '../../../flowdoc/index.ts'
import {
  mustBeDryRun,
  overrideOf,
  parseJsonObject,
  scriptsUsed,
  testRunRequest,
} from './requests.ts'

const flow = loadFlow(`format: 1
name: demo
target: distribution
steps:
  - id: fetch
    kind: builtin
    uses: fetch.crawl
  - id: geometry
    kind: script
    uses: content.geometry
  - id: again
    kind: script
    uses: content.geometry@3
  - id: labels
    kind: script
    uses: content.labels
`)

describe('scriptsUsed', () => {
  it('lists the scripts once with their steps and pins, builtin steps left out', () => {
    expect(scriptsUsed(flow)).toEqual([
      {
        name: 'content.geometry',
        mixed: true,
        steps: ['geometry', 'again'],
      },
      { name: 'content.labels', steps: ['labels'] },
    ])
  })

  it('reports a pin only when every step of the script pins the same revision', () => {
    const pinned = loadFlow(`format: 1
name: demo
target: distribution
steps:
  - {id: a, kind: script, uses: "content.geometry@3"}
  - {id: b, kind: script, uses: "content.geometry@3"}
  - {id: c, kind: script, uses: "content.labels@1"}
  - {id: d, kind: script, uses: "content.labels@2"}
`)
    expect(scriptsUsed(pinned)).toEqual([
      { name: 'content.geometry', pinned: 3, steps: ['a', 'b'] },
      { name: 'content.labels', mixed: true, steps: ['c', 'd'] },
    ])
  })

  it('finds nothing in a flow that cannot be read', () => {
    expect(scriptsUsed(loadFlow('steps: ['))).toEqual([])
  })
})

describe('overrideOf', () => {
  it.each([
    [{ kind: 'default' as const }, 'x', undefined],
    [{ kind: 'revision' as const, revision: 2 }, 'x', { revision: 2 }],
    [{ kind: 'draft' as const }, 'x', { content: 'x' }],
    [{ kind: 'draft' as const }, undefined, undefined],
  ])('turns %j with draft %j into %j', (choice, draft, expected) => {
    expect(overrideOf(choice, draft)).toEqual(expected)
  })
})

describe('parseJsonObject', () => {
  it.each([
    ['', { ok: true, value: undefined }],
    ['  ', { ok: true, value: undefined }],
    ['{"a": 1}', { ok: true, value: { a: 1 } }],
  ])('reads %j', (text, expected) => {
    expect(parseJsonObject(text)).toEqual(expected)
  })

  it.each(['[1]', '3', 'null', '{nope'])('refuses %j', (text) => {
    expect(parseJsonObject(text)).toMatchObject({ ok: false })
  })
})

describe('testRunRequest', () => {
  it('sends a draft as content and leaves the optional parts out', () => {
    expect(
      testRunRequest({
        flow: 'content',
        source: { draft: 'format: 1\n' },
        target: { distributionId: 'museums.pois' },
        dryRun: true,
        scripts: {},
      }),
    ).toEqual({
      flow: 'content',
      content: 'format: 1\n',
      distributionId: 'museums.pois',
      dryRun: true,
    })
  })

  it('names a stored revision, the step to stop after, params and scripts', () => {
    expect(
      testRunRequest({
        flow: 'content',
        source: { revision: 6 },
        target: { datasetId: 'museums' },
        untilStep: 'geometry',
        dryRun: false,
        params: { pageSize: 20 },
        scripts: { 'content.geometry': { revision: 2 } },
      }),
    ).toEqual({
      flow: 'content',
      revision: 6,
      datasetId: 'museums',
      untilStep: 'geometry',
      params: { pageSize: 20 },
      scripts: { 'content.geometry': { revision: 2 } },
      dryRun: false,
    })
  })

  it('reuses the outputs of an earlier run and names the steps to run again', () => {
    expect(
      testRunRequest({
        flow: 'content',
        source: {},
        target: { distributionId: 'museums.pois' },
        untilStep: 'geometry',
        reuseFrom: '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07',
        rerunSteps: ['geometry'],
        dryRun: true,
        scripts: { 'content.geometry': { content: 'x' } },
      }),
    ).toEqual({
      flow: 'content',
      distributionId: 'museums.pois',
      untilStep: 'geometry',
      reuseFrom: '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07',
      rerunSteps: ['geometry'],
      scripts: { 'content.geometry': { content: 'x' } },
      dryRun: true,
    })
  })

  it('leaves the steps to run again out without a run to reuse', () => {
    expect(
      testRunRequest({
        flow: 'content',
        source: {},
        target: {},
        rerunSteps: ['geometry'],
        dryRun: true,
        scripts: {},
      }),
    ).toEqual({ flow: 'content', dryRun: true })
  })

  it('takes the active revision when none is named', () => {
    expect(
      testRunRequest({
        flow: 'probe',
        source: {},
        target: {},
        dryRun: true,
        scripts: {},
      }),
    ).toEqual({ flow: 'probe', dryRun: true })
  })
})

describe('mustBeDryRun', () => {
  it('holds for a draft flow and for a script draft only', () => {
    expect(mustBeDryRun({ draft: 'x' }, {})).toBe(true)
    expect(mustBeDryRun({ revision: 3 }, { a: { content: 'x' } })).toBe(true)
    expect(mustBeDryRun({ revision: 3 }, { a: { revision: 1 } })).toBe(false)
    expect(mustBeDryRun({}, {})).toBe(false)
  })
})
