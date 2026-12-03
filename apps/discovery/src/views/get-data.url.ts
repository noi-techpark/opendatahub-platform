import { defineUrlSchema, oneOf } from 'opendatahub-vue-design/url-state'
import { snippetLanguageIds } from '@opendatahub/catalog-ui'

const ways = ['try', 'all', 'download', 'feed'] as const

/**
 * URL schema of /distributions/:id/get-data: the way to get the data and the language of the code. `view` is the registry's
 * name for a switch inside one view; absent, the browser's last choice or curl applies, and the
 * page writes a remembered choice to the link, so a shared link shows what its sender saw.
 */
export const getDataUrl = defineUrlSchema({
  view: oneOf(snippetLanguageIds, { history: 'replace' }),
  // The way to get the data: "Try it" or "Fetch every record", whichever the distribution has.
  way: oneOf(ways, { history: 'replace' }),
})
