import { defineUrlSchema, oneOf } from '@odh/design-system/url-state'
import { natureValues } from '@opendatahub/api'

/** URL schema of /datasets/:id: the data type the table of distributions is narrowed to. The map tab has `mapUrl`. */
export const datasetUrl = defineUrlSchema({
  nature: oneOf(natureValues),
})
