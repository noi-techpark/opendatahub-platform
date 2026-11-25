import { describe, expect, it } from 'vitest'
import type { Binding } from '../../../composables/engine-types.ts'
import { english } from '../../../../test/english.ts'
import { afterRunFlows, bindingLine, triggerSummary } from './trigger.ts'

function binding(overrides: Partial<Binding>): Binding {
  return {
    id: 'rule.content.opendatahub-content.any',
    scope: 'rule',
    flow: 'content',
    match: { standard: 'opendatahub-content' },
    params: {},
    enabled: true,
    version: 1,
    ...overrides,
  } as Binding
}

describe('the trigger summary', () => {
  it('says what a binding matches and how often it runs', () => {
    expect(
      bindingLine(english, binding({ schedule: { everySeconds: 21_600 } })),
    ).toBe('Every distribution (Open Data Hub content), every 6 hours')
    expect(bindingLine(english, binding({ schedule: null }))).toBe(
      'Every distribution (Open Data Hub content), manual only',
    )
  })

  it("marks a distribution's own schedule and a disabled binding", () => {
    const line = bindingLine(
      english,
      binding({
        scope: 'distribution',
        distributionId: 'museums.pois',
        match: undefined,
        enabled: false,
        schedule: { everySeconds: 3600 },
      }),
    )
    expect(line).toBe('museums.pois · own schedule, every hour (disabled)')
  })

  it('reads the flows it follows from on.afterRun', () => {
    expect(
      afterRunFlows({
        on: [{ afterRun: { flows: ['content', 'gtfs'] } }, { other: 1 }],
      }),
    ).toEqual(['content', 'gtfs'])
    expect(afterRunFlows({})).toEqual([])
    expect(afterRunFlows(null)).toEqual([])
    expect(afterRunFlows({ on: 'x' })).toEqual([])
  })

  it('lists bindings, then the flows it follows, and is empty when nothing starts it', () => {
    const summary = triggerSummary(
      english,
      [binding({ schedule: { everySeconds: 3600 } })],
      { on: [{ afterRun: { flows: ['content'] } }] },
    )
    expect(summary).toEqual({
      empty: false,
      lines: [
        'Every distribution (Open Data Hub content), every hour',
        'After a run of content',
      ],
    })
    expect(triggerSummary(english, [], {})).toEqual({ empty: true, lines: [] })
  })

  it('shows four lines and counts the rest', () => {
    const many = Array.from({ length: 6 }, (_, index) =>
      binding({ id: `b${index}`, schedule: { everySeconds: 3600 } }),
    )
    const summary = triggerSummary(english, many, null)
    expect(summary.lines).toHaveLength(5)
    expect(summary.lines.at(-1)).toBe('and 2 more')
  })
})
