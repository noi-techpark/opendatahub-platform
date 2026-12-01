import { defineUrlSchema, flag, oneOf } from 'opendatahub-vue-design/url-state'
import {
  queueSortKeys,
  sortOrders,
} from '../../components/pipelines/queues/queues.ts'

// URL schema of /catalog/pipelines/queues
export const queuesUrl = defineUrlSchema({
  sort: oneOf(queueSortKeys, { default: 'queued' }),
  order: oneOf(sortOrders, { default: 'desc' }),
  backlog: flag(),
  // A shared link opens refreshing unless it says `live=0`.
  live: flag({ default: true }),
})
