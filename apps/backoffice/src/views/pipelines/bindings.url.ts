import {
  defineUrlSchema,
  flag,
  list,
  oneOf,
  text,
  type UrlStateOf,
} from 'opendatahub-vue-design/url-state'
import {
  bindingScopes,
  type BindingsFilter,
} from '../../components/pipelines/bindings/bindings-list.ts'
import { runStatuses } from '../../composables/engine-filters.ts'
import { pagingFields } from '../paging.url.ts'

// URL schema of /catalog/pipelines/bindings
export const bindingsUrl = defineUrlSchema({
  q: text(),
  // flow=a&flow=b: the bindings of any of these flows.
  flow: list(text({ history: 'push' }), { style: 'repeat' }),
  scope: oneOf(bindingScopes),
  paused: flag(),
  // The status of the last run, status=failed&status=running.
  status: list(oneOf(runStatuses), { style: 'repeat' }),
  ...pagingFields(),
})

export type BindingsUrlState = UrlStateOf<typeof bindingsUrl.fields>

export function bindingsFilter(state: BindingsUrlState): BindingsFilter {
  return {
    flows: state.flow,
    scope: state.scope ?? '',
    paused: state.paused,
    status: state.status.filter((item) => item !== undefined),
    q: state.q,
  }
}
