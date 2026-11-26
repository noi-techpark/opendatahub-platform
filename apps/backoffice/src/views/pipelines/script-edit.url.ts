import { defineUrlSchema, oneOf } from '@odh/design-system/url-state'

// URL schema of /catalog/pipelines/scripts/:script/edit
export const scriptEditUrl = defineUrlSchema({
  // The tab of the editor; a new script has only the source.
  view: oneOf(['source', 'revisions'], { default: 'source' }),
})
