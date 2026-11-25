import { describe, expect, it } from 'vitest'
import { orchestratorExamples } from '../../../../test/mocks/contract-examples.ts'
import type {
  Binding,
  RevisionSummary,
} from '../../../composables/engine-types.ts'
import {
  bindingTags,
  datasetScope,
  decidedByWords,
  heldByWords,
  idWords,
  intervalText,
  matchText,
  pinOptions,
  scheduleText,
} from './binding-text.ts'
import { english as t } from '../../../../test/english.ts'

const rule = orchestratorExamples.listBindings[0] as Binding
const override = orchestratorExamples.getBinding as Binding

describe('what a binding applies to', () => {
  it('names it', () => {
    expect(matchText(t, rule)).toBe(
      'Every distribution (Open Data Hub content)',
    )
    expect(matchText(t, { scope: 'rule', match: {} })).toBe(
      'Every distribution',
    )
    expect(
      matchText(t, {
        scope: 'rule',
        match: { standard: 'gtfs', nature: 'static' },
      }),
    ).toBe('Every distribution (GTFS, Static)')
    expect(matchText(t, override)).toBe('museums.pois · own schedule')
  })

  it('names the binding of one dataset like the override of one distribution', () => {
    expect(matchText(t, { scope: 'dataset', datasetId: 'museums' })).toBe(
      'museums · own schedule',
    )
    expect(
      matchText(t, {
        scope: 'dataset',
        datasetId: 'museums',
        match: { standard: 'gtfs', nature: 'static' },
      }),
    ).toBe('museums · GTFS, Static only · own schedule')
    expect(datasetScope(t, 'museums', {})).toBe('museums')
  })

  it('names a binding known by its id only', () => {
    expect(idWords(t, 'rule.gtfs.gtfs.static')).toBe(
      'Every distribution (GTFS, Static)',
    )
    expect(idWords(t, 'dataset.content.museums.any.any')).toBe(
      'museums · own schedule',
    )
    expect(idWords(t, 'dataset.content.museums.gtfs.any')).toBe(
      'museums · GTFS only · own schedule',
    )
    expect(idWords(t, 'distribution.content.museums.pois')).toBe(
      'museums.pois · own schedule',
    )
    expect(idWords(t, 'all.projection')).toBe('Every dataset or the catalog')
  })

  it('says in plain words which settings decide', () => {
    expect(decidedByWords(t, 'dataset.content.museums.any.any')).toContain(
      "dataset's settings",
    )
    expect(decidedByWords(t, 'distribution.content.museums.pois')).toContain(
      'own settings',
    )
    expect(decidedByWords(t, 'rule.content.any.any')).toBe(
      'the most specific rule',
    )
    for (const id of [
      'dataset.content.museums.any.any',
      'distribution.content.museums.pois',
    ])
      expect(decidedByWords(t, id)).not.toMatch(/binding|override|scope/i)
  })

  it('says who holds a flow', () => {
    expect(heldByWords(t, 'global')).toBe('the pause on all pipelines')
    expect(heldByWords(t, 'flow:content')).toBe('the pause on content')
    expect(heldByWords(t, 'binding:rule.gtfs.gtfs.static')).toBe(
      'the pause on Every distribution (GTFS, Static)',
    )
  })
})

describe('schedules', () => {
  it('reads an interval in the largest whole unit', () => {
    expect(intervalText(t, 900)).toBe('every 15 minutes')
    expect(intervalText(t, 3600)).toBe('every hour')
    expect(intervalText(t, 21_600)).toBe('every 6 hours')
    expect(intervalText(t, 86_400)).toBe('every day')
    expect(intervalText(t, 90)).toBe('every 90 seconds')
  })

  it('tells manual and periodic apart', () => {
    expect(scheduleText(t, null)).toBe('Manual only')
    expect(scheduleText(t, { everySeconds: 3600 })).toBe('every hour')
  })
})

describe('tags of a binding', () => {
  it('shows a script pin and what was removed', () => {
    expect(bindingTags(t, override).map((tag) => tag.label)).toContain(
      'content.geometry at r5',
    )
    const labels = (scope: Binding['scope']) =>
      bindingTags(t, { ...rule, scope, orphan: true }).map((tag) => tag.label)
    expect(labels('distribution')).toContain('Distribution removed')
    expect(labels('dataset')).toContain('Dataset removed')
  })
})

describe('pin options', () => {
  const items = [
    { revision: 9, active: true, message: 'newest' },
    { revision: 8, active: false, message: 'older' },
  ] as RevisionSummary[]

  it('lists the revisions after following the active one', () => {
    expect(pinOptions(t, items, '').map((option) => option.value)).toEqual([
      '',
      '9',
      '8',
    ])
    expect(pinOptions(t, items, '')[1]!.label).toBe(
      'Revision 9 (active): newest',
    )
    expect(pinOptions(t, items, '', 9)[0]!.label).toBe(
      'Follow the active revision (r9 now)',
    )
  })

  it('keeps a pinned revision that is older than the pages loaded', () => {
    const options = pinOptions(t, items, '2')
    expect(options.at(-1)).toEqual({ value: '2', label: 'Revision 2 (pinned)' })
    expect(pinOptions(t, items, '8')).toHaveLength(3)
  })
})
