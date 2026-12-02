import vue from '@opendatahub/eslint-config/vue'
import { appBoundaries } from '@opendatahub/eslint-config/boundaries'
import { allowNewTabs } from '@opendatahub/eslint-config/new-tabs'

export default [
  ...vue,
  {
    ignores: ['playwright-report/**', 'test-results/**', 'public/widgets/**'],
  },
  ...appBoundaries(),
  // A store widget's link opens, once confirmed, outside its sandboxed frame
  ...allowNewTabs(['src/components/dashboard/StoreWidgetFrame.vue']),
]
