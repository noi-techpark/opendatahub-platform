import { defineUrlSchema } from '@odh/design-system/url-state'
import { pagingFields } from '../paging.url.ts'

// URL schema of /catalog/timeseries: the numbered page of the build history.
export const timeseriesIndexUrl = defineUrlSchema({
  ...pagingFields(20),
})
