import base from '@opendatahub/eslint-config/base'
import { importBoundaries, noVue } from '@opendatahub/eslint-config/boundaries'

export default [
  ...base,
  ...importBoundaries('pin', [{ dir: 'src', patterns: [noVue] }]),
]
