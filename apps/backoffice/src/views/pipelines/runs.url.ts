import {
  defineUrlSchema,
  list,
  oneOf,
  text,
  toQueryRecord,
  type UrlStateOf,
} from '@odh/design-system/url-state'
import {
  runStatuses,
  runTriggers,
  sincePresets,
  type RunListFilter,
} from '../../composables/engine-filters.ts'
import type { FlowRunStatus } from '../../composables/engine-types.ts'
import { cursorFields } from '../paging.url.ts'

const failedOnly: FlowRunStatus[] = ['failed']
const statusList = list(oneOf(runStatuses), { default: failedOnly })

// A value with no valid status is invalid, not "every status", which is `status=`.
const statuses: typeof statusList = {
  ...statusList,
  parse(values) {
    const parsed = statusList.parse(values)
    return (values[0] ?? '') !== '' && !parsed?.length ? undefined : parsed
  },
}
const windows = sincePresets.map((preset) => preset.value)

// URL schema of /catalog/pipelines/runs
export const runsUrl = defineUrlSchema({
  // The default is the failed runs. `status=` is every status.
  status: statuses,
  // `all` shows the runs somebody dismissed, `hide` leaves them out.
  dismissed: oneOf(['hide', 'all'], { default: 'hide' }),
  flow: text({ history: 'push' }),
  distribution: text({ history: 'push' }),
  dataset: text({ history: 'push' }),
  trigger: oneOf(runTriggers),
  since: oneOf(windows, { default: 'any' }),
  ...cursorFields(),
})

export type RunsUrlState = UrlStateOf<typeof runsUrl.fields>

export function runFilter(state: RunsUrlState): RunListFilter {
  return {
    flow: state.flow,
    distributionId: state.distribution,
    datasetId: state.dataset,
    trigger: state.trigger ?? '',
    status: state.status.filter((item) => item !== undefined),
    hideDismissed: state.dismissed === 'hide',
    since: state.since,
  }
}

export function runsPatch(filter: RunListFilter): Partial<RunsUrlState> {
  return {
    flow: filter.flow,
    distribution: filter.distributionId,
    dataset: filter.datasetId,
    trigger: filter.trigger || undefined,
    status: filter.status,
    dismissed: filter.hideDismissed ? 'hide' : 'all',
    since: filter.since,
    page: 1,
    cursor: '',
  }
}

/** The query of a link to the runs list showing `filter`. */
export function runsQuery(filter: RunListFilter) {
  return toQueryRecord(runsUrl.write(runsPatch(filter)))
}
