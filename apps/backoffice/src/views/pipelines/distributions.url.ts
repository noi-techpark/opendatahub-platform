import {
  defineUrlSchema,
  flag,
  oneOf,
  text,
  type UrlStateOf,
} from 'opendatahub-vue-design/url-state'
import type { Nature, StandardName } from '../../api/types.ts'
import { natureKeys, standardKeys } from '../../catalog/labels.ts'
import type {
  DistributionFilter,
  LastStatus,
} from '../../components/pipelines/distributions/distributions.ts'
import { runStatuses } from '../../composables/engine-filters.ts'
import { pagingFields } from '../paging.url.ts'

const standards = Object.keys(standardKeys) as StandardName[]
const natures = Object.keys(natureKeys) as Nature[]
const lastStatuses: LastStatus[] = [...runStatuses, 'none']

// URL schema of /catalog/pipelines/distributions
export const distributionsUrl = defineUrlSchema({
  q: text(),
  standard: oneOf(standards),
  nature: oneOf(natures),
  flow: text({ history: 'push' }),
  // The status of the last run of a flow, or `none` for no run yet.
  status: oneOf(lastStatuses),
  paused: flag(),
  // Distributions no flow applies to.
  none: flag(),
  sort: oneOf(['id', 'next'], { default: 'id' }),
  ...pagingFields(),
})

export type DistributionsUrlState = UrlStateOf<typeof distributionsUrl.fields>

export function distributionFilter(
  state: DistributionsUrlState,
): DistributionFilter {
  return {
    q: state.q,
    standard: state.standard ?? '',
    nature: state.nature ?? '',
    flow: state.flow,
    status: state.status ?? '',
    pausedOnly: state.paused,
    withoutFlows: state.none,
    sort: state.sort,
  }
}
