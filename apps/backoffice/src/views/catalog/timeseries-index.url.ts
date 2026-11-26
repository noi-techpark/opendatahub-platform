import { defineUrlSchema } from '@odh/design-system/url-state'
import { cursorFields } from '../paging.url.ts'

// URL schema of /catalog/timeseries: the page of the build history that is open.
export const timeseriesIndexUrl = defineUrlSchema({
  ...cursorFields(),
})
