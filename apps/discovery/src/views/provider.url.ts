import { defineUrlSchema, int } from 'opendatahub-vue-design/url-state'
import { datasetPageSize } from './collection.url.ts'

/** URL schema of /providers/:id: the page of its table of datasets. */
export const providerUrl = defineUrlSchema({
  page: int({ min: 1, default: 1 }),
  pagesize: datasetPageSize(),
})
