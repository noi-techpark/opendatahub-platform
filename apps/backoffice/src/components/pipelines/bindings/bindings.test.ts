import { describe, expect, it } from 'vitest'
import { orchestratorExamples } from '../../../../test/mocks/contract-examples.ts'
import type { Binding } from '../../../composables/engine-types.ts'
import {
  bindingRank,
  bindingInputOf,
  idWords,
  parseUnifiedDiff,
  pinChoices,
  pinsToSave,
  scheduleFromParts,
  scheduleParts,
  scheduleProblem,
} from './bindings.ts'

const rule = orchestratorExamples.listBindings[0] as Binding
const override = orchestratorExamples.getBinding as Binding

describe('what a binding applies to', () => {
  it('answers in English for the engine pause texts', () => {
    expect(idWords('rule.gtfs.gtfs.static')).toBe(
      'Every distribution (GTFS, Static)',
    )
  })

  it('ranks the scopes from `all` to one distribution', () => {
    const rank = (scope: Binding['scope'], match: Binding['match'] = {}) =>
      bindingRank({ scope, match })
    expect(rank('all')).toBeLessThan(rank('rule'))
    expect(rank('rule', { standard: 'gtfs', nature: 'static' })).toBeLessThan(
      rank('dataset'),
    )
    expect(rank('dataset')).toBeLessThan(rank('dataset', { nature: 'static' }))
    expect(
      rank('dataset', { standard: 'gtfs', nature: 'static' }),
    ).toBeLessThan(rank('distribution'))
  })
})

describe('schedules', () => {
  it('edits an interval in the largest whole unit', () => {
    expect(scheduleParts({ everySeconds: 21_600 })).toEqual({
      mode: 'every',
      count: '6',
      unit: 'hours',
    })
    expect(scheduleParts({ everySeconds: 90 * 60 })).toEqual({
      mode: 'every',
      count: '90',
      unit: 'minutes',
    })
    expect(scheduleParts({ everySeconds: 2 * 86_400 })).toMatchObject({
      count: '2',
      unit: 'days',
    })
    expect(scheduleParts(null).mode).toBe('manual')
    expect(scheduleParts(undefined)).toEqual({
      mode: 'every',
      count: '1',
      unit: 'days',
    })
  })

  it('round-trips a schedule through the form', () => {
    for (const schedule of [
      null,
      { everySeconds: 900 },
      { everySeconds: 7200 },
    ])
      expect(scheduleFromParts(scheduleParts(schedule))).toEqual(schedule)
  })

  it('refuses an interval that is not a whole number of at least a minute', () => {
    const every = (count: string) => ({
      mode: 'every' as const,
      count,
      unit: 'minutes' as const,
    })
    expect(scheduleProblem(every(''))).toBe(
      'backoffice.pipelines.bindings.schedule.whole',
    )
    expect(scheduleProblem(every('0'))).not.toBe('')
    expect(scheduleProblem(every('1.5'))).not.toBe('')
    expect(scheduleProblem(every('1'))).toBe('')
    expect(scheduleFromParts(every('0'))).toBeUndefined()
    expect(scheduleProblem({ mode: 'manual', count: '', unit: 'hours' })).toBe(
      '',
    )
  })
})

describe('script pins', () => {
  it('turns the chosen revisions into the pins to send', () => {
    expect(pinsToSave({ a: '3', b: '', c: '12' })).toEqual({ a: 3, c: 12 })
    expect(pinsToSave({ a: '' })).toBeUndefined()
    expect(pinsToSave({})).toBeUndefined()
    expect(pinChoices({ a: 3 })).toEqual({ a: '3' })
    expect(pinChoices(undefined)).toEqual({})
  })
})

describe('bindingInputOf', () => {
  it('keeps the dataset of a dataset binding', () => {
    const own = {
      ...rule,
      scope: 'dataset',
      datasetId: 'museums',
      match: { standard: 'gtfs' },
    } as Binding
    expect(bindingInputOf(own, {})).toMatchObject({
      scope: 'dataset',
      datasetId: 'museums',
      match: { standard: 'gtfs' },
    })
  })

  it('keeps identity and version, and applies the changes', () => {
    const input = bindingInputOf(override, {
      params: { pageSize: 10 },
      schedule: null,
      pinnedRevision: undefined,
      enabled: false,
    })
    expect(input).toEqual({
      scope: 'distribution',
      flow: 'content',
      distributionId: 'museums.pois',
      params: { pageSize: 10 },
      schedule: null,
      scriptPins: { 'content.geometry': 5 },
      enabled: false,
      version: 3,
    })
  })

  it('carries a rule match and its schedule', () => {
    const input = bindingInputOf(rule, {})
    expect(input.match).toEqual({ standard: 'opendatahub-content' })
    expect(input.schedule).toEqual({ everySeconds: 86_400 })
    expect(input).not.toHaveProperty('distributionId')
  })
})

describe('diffs', () => {
  it('classifies the lines of a unified diff', () => {
    const lines = parseUnifiedDiff(
      '--- a r1\n+++ a r2\n@@ -1 +1 @@\n x\n-y\n+z\n',
    )
    expect(lines.map((line) => line.kind)).toEqual([
      'file',
      'file',
      'hunk',
      'context',
      'remove',
      'add',
    ])
  })
})
