import { defineUrlSchema } from 'opendatahub-vue-design/url-state'
import { mapUrlFields } from '@opendatahub/catalog-ui'

/** URL schema of /datasets/:id/map and /distributions/:id/map: the layers on, the view and the selected record. */
export const mapUrl = defineUrlSchema({ ...mapUrlFields })
