import vue from '@opendatahub/eslint-config/vue'
import {
  importBoundaries,
  noNode,
  noNodeFolder,
  noVue,
  noVueFolder,
} from '@opendatahub/eslint-config/boundaries'
import { allowNewTabs } from '@opendatahub/eslint-config/new-tabs'

export default [
  ...vue,
  ...importBoundaries('auth', [
    { dir: 'src/core', patterns: [noVue, noVueFolder, noNode, noNodeFolder] },
    { dir: 'src/vue', patterns: [noNode, noNodeFolder] },
    { dir: 'test', patterns: [noVue] },
  ]),
  // The sign-in popup is a window of the session, not a link.
  ...allowNewTabs(['src/core/session/popup.ts']),
]
