import vue from '@opendatahub/eslint-config/vue'
import { appBoundaries } from '@opendatahub/eslint-config/boundaries'
import { allowNewTabs } from '@opendatahub/eslint-config/new-tabs'

export default [
  ...vue,
  { ignores: ['playwright-report/**', 'test-results/**'] },
  ...appBoundaries(),
  // An API's documentation and OpenAPI description sit beside the snippets a person copies from.
  ...allowNewTabs(['src/components/distribution/GetDataTab.vue']),
]
