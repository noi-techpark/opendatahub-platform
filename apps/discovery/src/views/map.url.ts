import { defineUrlSchema, mapUrlFields } from '@odh/design-system/url-state'

/** URL schema of /datasets/:id/map and /distributions/:id/map: the layers on, the view and the selected record. */
export const mapUrl = defineUrlSchema({ ...mapUrlFields() })
