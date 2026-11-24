import base from '@opendatahub/eslint-config/base'
import {
  importBoundaries,
  noNode,
  noNodeFolder,
} from '@opendatahub/eslint-config/boundaries'

export default [
  ...base,
  ...importBoundaries('config', [
    { dir: 'src/runtime', patterns: [noNode, noNodeFolder] },
  ]),
]
