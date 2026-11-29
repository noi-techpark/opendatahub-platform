import { defineUrlSchema, oneOf } from 'opendatahub-vue-design/url-state'

// URL schema of /catalog/pipelines/scripts/:script/edit
export const scriptEditUrl = defineUrlSchema({
  // The tab of the editor; a new script has only the source.
  view: oneOf(['source', 'revisions'], { default: 'source' }),
})
