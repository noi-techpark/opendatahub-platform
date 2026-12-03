import { defineUrlSchema, int } from 'opendatahub-vue-design/url-state'
import { distributionPageSize } from './dataset.url.ts'

/** URL schema of /providers/:id: the page of its table of distributions. */
export const providerUrl = defineUrlSchema({
  page: int({ min: 1, default: 1 }),
  pagesize: distributionPageSize(),
})
