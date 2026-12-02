import vue from '@opendatahub/eslint-config/vue'
import { appBoundaries } from '@opendatahub/eslint-config/boundaries'
import { allowNewTabs } from '@opendatahub/eslint-config/new-tabs'

export default [
  ...vue,
  {
    ignores: ['playwright-report/**', 'test-results/**', 'public/widgets/**'],
  },
  ...appBoundaries(),
  // The store opens beside the dashboard, whose unsaved edits it would lose; a widget's link opens
  // only after the person confirms it, out of the sandboxed frame.
  ...allowNewTabs([
    'src/components/dashboard/EditToolbar.vue',
    'src/components/dashboard/StoreBrowseCard.vue',
    'src/components/dashboard/StoreWidgetFrame.vue',
  ]),
]
