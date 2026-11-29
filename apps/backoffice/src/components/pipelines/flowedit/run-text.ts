import type { TagTone } from 'opendatahub-vue-design'
import type {
  FlowRun,
  FlowRunStatus,
} from '../../../composables/engine-types.ts'
import type { Translate } from '../bindings/binding-text.ts'

export const runTones: Record<FlowRunStatus, TagTone> = {
  queued: 'muted',
  running: 'outline',
  succeeded: 'success',
  failed: 'danger',
  cancelled: 'warning',
}

export function runStatusText(t: Translate, status: FlowRunStatus): string {
  return t(`backoffice.pipelines.status.run.${status}`)
}

export function runTargetText(t: Translate, run: FlowRun): string {
  return (
    run.distributionId ??
    run.datasetId ??
    t('backoffice.pipelines.runs.catalog')
  )
}

export function runTriggerText(
  t: Translate,
  run: Pick<FlowRun, 'trigger' | 'requestedBy'>,
): string {
  const trigger = t(`backoffice.pipelines.trigger.${run.trigger}`)
  return run.requestedBy
    ? t('backoffice.pipelines.runs.triggerBy', {
        trigger,
        user: run.requestedBy,
      })
    : trigger
}

export function runStepsText(t: Translate, run: FlowRun): string {
  const done = run.steps.filter((step) =>
    ['succeeded', 'skipped'].includes(step.status),
  ).length
  return t('backoffice.pipelines.runs.stepsDone', {
    done,
    total: run.steps.length,
  })
}

// UTC with the zone shown, as everywhere in the backoffice, in the language of the person.
export function formatWhen(locale: string, value: string | undefined): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
    timeZoneName: 'short',
  }).format(date)
}
