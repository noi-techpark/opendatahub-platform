import vue from '@opendatahub/eslint-config/vue'
import {
  importBoundaries,
  noNode,
  noNodeFolder,
  noVue,
  noVueFolder,
} from '@opendatahub/eslint-config/boundaries'

export default [
  ...vue,
  ...importBoundaries('i18n', [
    { dir: 'src/core', patterns: [noVue, noVueFolder, noNode, noNodeFolder] },
    { dir: 'src/vue', patterns: [noNode, noNodeFolder] },
    { dir: 'src/node', patterns: [noVue, noVueFolder] },
  ]),
]
