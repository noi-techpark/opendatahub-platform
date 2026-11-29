import {
  defineUrlSchema,
  int,
  oneOf,
  selection,
} from 'opendatahub-vue-design/url-state'

// URL schema of /catalog/pipelines/runs/:runId
export const runDetailUrl = defineUrlSchema({
  // How the steps are shown: the graph or the outline.
  view: oneOf(['graph', 'list'], { default: 'graph' }),
  // sel=step:<step id>; absent, the step that needs a look.
  sel: selection(),
  // What the step panel shows of the selected step.
  panel: oneOf(['logs', 'io', 'compare'], { default: 'logs' }),
  // The item of a forEach step; absent, the first that failed.
  item: int({ min: 0 }),
})
