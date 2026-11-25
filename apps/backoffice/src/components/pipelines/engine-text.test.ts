import { createLocale, type Locale } from '@opendatahub/i18n'
import { createI18nPlugin, useMessages } from '@opendatahub/i18n/vue'
import { config, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { describe, expect, it } from 'vitest'
import { ApiError } from '../../api/result.ts'
import type { FlowRun, StepRun } from '../../composables/engine-types.ts'
import { orchestratorExamples } from '../../../test/mocks/contract-examples.ts'
import {
  heldByText,
  itemsSummary,
  progressLabel,
  runOutcomeText,
  runProblemMessage,
  runTargetOf,
  stepsDoneText,
  streamLabel,
  triggerLabel,
} from './engine.ts'

const failed = orchestratorExamples.listFlowRuns.items[0] as FlowRun

function translator(locale: Locale) {
  let t!: ReturnType<typeof useMessages>['t']
  const shared = config.global.plugins
  config.global.plugins = []
  mount(
    defineComponent({
      setup() {
        t = useMessages().t
        return () => h('div')
      },
    }),
    {
      global: {
        plugins: [
          createI18nPlugin(
            createLocale({ languages: [locale], document: null }),
          ),
        ],
      },
    },
  )
  config.global.plugins = shared
  return t
}

const en = translator('en')
const it_ = translator('it')
const de = translator('de')

describe('run outcome in three languages', () => {
  const finals = new Set(['write'])
  const run = (fields: Partial<FlowRun>) => ({ ...failed, ...fields })

  it.each([
    [
      { status: 'queued' as const },
      'Not started',
      'Non avviata',
      'Nicht gestartet',
    ],
    [
      { status: 'failed' as const, failedStep: 'geometry' },
      'Failed at step geometry',
      'Non riuscita al passo geometry',
      'Fehlgeschlagen bei Schritt geometry',
    ],
    [
      { status: 'failed' as const, failedStep: 'write' },
      'Failed in the finally step write',
      'Non riuscita nel passo finale write',
      'Fehlgeschlagen im Abschlussschritt write',
    ],
    [
      { status: 'succeeded' as const, stoppedAtStep: 'fetch' },
      'Stopped early at fetch; nothing was written for the flow',
      'Fermata in anticipo al passo fetch; per il flusso non è stato scritto nulla',
      'Vorzeitig bei fetch beendet; für den Flow wurde nichts geschrieben',
    ],
  ])('words %j', (fields, english, italian, german) => {
    const current = run({
      stoppedAtStep: undefined,
      failedStep: undefined,
      ...fields,
    })
    expect(runOutcomeText(current, en, finals).text).toBe(english)
    expect(runOutcomeText(current, it_, finals).text).toBe(italian)
    expect(runOutcomeText(current, de, finals).text).toBe(german)
  })

  it('keeps the tone of the untranslated outcome', () => {
    expect(runOutcomeText(run({ status: 'cancelled' }), en).tone).toBe('yellow')
  })
})

describe('words of a run', () => {
  it('names the trigger with who asked, in the language of the page', () => {
    const run = { trigger: 'retry' as const, requestedBy: 'bob' }
    expect(triggerLabel(run, en)).toBe('Retry by bob')
    expect(triggerLabel(run, it_)).toBe('Nuovo tentativo da bob')
    expect(triggerLabel(run, de)).toBe('Wiederholung durch bob')
    expect(triggerLabel({ trigger: 'schedule' }, en)).toBe('Schedule')
  })

  it('names the target, the catalog when the run has none', () => {
    expect(runTargetOf({ ...failed, distributionId: 'a.b' }, en).label).toBe(
      'a.b',
    )
    const none = { ...failed, distributionId: undefined, datasetId: undefined }
    expect(runTargetOf(none, en).label).toBe('The catalog')
    expect(runTargetOf(none, de).label).toBe('Der Katalog')
  })

  it('counts the steps done', () => {
    const run = {
      ...failed,
      steps: [
        { stepId: 'a', status: 'succeeded', attempts: 1 },
        { stepId: 'b', status: 'running', attempts: 1 },
      ],
    } as FlowRun
    expect(stepsDoneText(run, en)).toBe('1 of 2 steps done')
    expect(stepsDoneText(run, de)).toBe('1 von 2 Schritten erledigt')
  })

  it('explains a newer run and keeps the server words for anything else', () => {
    const problem = (kind: string) =>
      new ApiError(409, 'server text', {
        type: `https://opendatahub.com/problems/${kind}`,
      })
    expect(runProblemMessage(problem('newer-run'), en)).toContain(
      'Start a new run',
    )
    expect(runProblemMessage(problem('newer-run'), it_)).toContain(
      'nuova esecuzione',
    )
    expect(runProblemMessage(problem('run-active'), en)).toBe('server text')
    expect(runProblemMessage(new Error('boom'), en)).toBe(
      'Something went wrong.',
    )
  })

  it('names what holds a run', () => {
    expect(heldByText('global', en)).toBe('the pause on all pipelines')
    expect(heldByText('flow:content', en)).toBe('the pause on content')
    expect(heldByText('binding:rule.gtfs.gtfs.static', de)).toBe(
      'die Pause für rule.gtfs.gtfs.static',
    )
  })
})

describe('items and progress', () => {
  const at = '2026-11-22T12:00:00Z'
  const row = (status: StepRun['status']) => ({ status })

  it('counts the statuses, the ones that need a look first', () => {
    const rows = [
      row('succeeded'),
      row('failed'),
      row('running'),
      row('skipped'),
    ]
    expect(itemsSummary(rows, en)).toBe(
      '4 items: 1 failed, 1 running, 1 succeeded, 1 skipped',
    )
    expect(itemsSummary([row('succeeded')], en)).toBe('1 item: 1 succeeded')
    expect(itemsSummary([row('succeeded')], de)).toBe(
      '1 Element: 1 erfolgreich',
    )
  })

  it('words the progress with and without a total', () => {
    expect(progressLabel({ done: 3, total: 9, message: 'rows', at }, en)).toBe(
      '3 of 9 rows',
    )
    expect(progressLabel({ done: 3, at }, en)).toBe('3')
    expect(progressLabel({ done: 3, total: 9, at }, it_)).toBe('3 di 9')
  })
})

describe('the live log status', () => {
  it('names the states', () => {
    expect(streamLabel('live', '', en)).toBe('Following live')
    expect(streamLabel('idle', '', en)).toBe('')
    expect(streamLabel('reconnecting', '', en)).toContain('resuming')
    expect(streamLabel('reconnecting', 'quiet', en)).toContain(
      'The live log went quiet.',
    )
  })

  it('words the codes the stream keeps as errors, and shows a network message as it is', () => {
    expect(streamLabel('failed', 'refused:403', en)).toBe(
      'The live log was refused (403).',
    )
    expect(streamLabel('failed', 'refused:403', de)).toBe(
      'Das Live-Log wurde abgelehnt (403).',
    )
    expect(streamLabel('failed', 'answered:502', en)).toBe(
      'The live log answered 502.',
    )
    expect(streamLabel('failed', 'Failed to fetch', en)).toBe('Failed to fetch')
    expect(streamLabel('failed', '', en)).toBe('The live log is not available.')
  })
})
