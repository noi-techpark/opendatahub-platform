import { changelogStateValues } from '@opendatahub/api'
import { defineUrlSchema, oneOf, text } from 'opendatahub-vue-design/url-state'
import { pagingFields } from '../paging.url.ts'

// URL schema of /catalog/changelog: the state the list is narrowed to, the title search, the page.
export const changelogListUrl = defineUrlSchema({
  state: oneOf(changelogStateValues, { history: 'push' }),
  q: text(),
  ...pagingFields(),
})
