import base from '@opendatahub/eslint-config/base'
import {
  importBoundaries,
  noNode,
  noVue,
  noVueFolder,
} from '@opendatahub/eslint-config/boundaries'

// Vue is for the chart's own folder, `src/vue/`: the schemas, options and URL builders that a host
// imports through `./core` stay framework-free.
export default [
  ...base,
  ...importBoundaries('widgets', [
    { dir: 'src', patterns: [noNode] },
    {
      dir: 'src/{native,databrowser,timeseries-chart}',
      patterns: [noVue, noVueFolder, noNode],
    },
  ]),
]
