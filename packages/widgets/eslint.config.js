import base from '@opendatahub/eslint-config/base'
import {
  importBoundaries,
  noNode,
  noVue,
} from '@opendatahub/eslint-config/boundaries'

export default [
  ...base,
  ...importBoundaries('widgets', [{ dir: 'src', patterns: [noVue, noNode] }]),
]
