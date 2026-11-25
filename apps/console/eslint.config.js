import vue from '@opendatahub/eslint-config/vue'
import { appBoundaries } from '@opendatahub/eslint-config/boundaries'

export default [
  ...vue,
  {
    ignores: ['playwright-report/**', 'test-results/**', 'public/widgets/**'],
  },
  ...appBoundaries(),
]
