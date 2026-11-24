import vue from '@opendatahub/eslint-config/vue'
import {
  importBoundaries,
  noVue,
  noVueFolder,
} from '@opendatahub/eslint-config/boundaries'

export default [
  ...vue,
  ...importBoundaries('identity', [
    { dir: 'src/core', patterns: [noVue, noVueFolder] },
    { dir: 'test', patterns: [noVue] },
  ]),
]
