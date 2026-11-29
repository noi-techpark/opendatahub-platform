import {
  defineUrlSchema,
  oneOf,
  selection,
  text,
  type UrlStateOf,
} from 'opendatahub-vue-design/url-state'
import { TRIGGER_ID } from '../../components/pipelines/canvas/model.ts'

// The panels of the flow editor that show what a link can name. The settings form and the test
// run form ask for input, and the changes and the problems describe the draft of one person, so
// none of them is in the link.
export const flowEditPanels = ['node', 'trigger', 'code', 'revisions'] as const

export type FlowEditPanel = (typeof flowEditPanels)[number]

// URL schema of /catalog/pipelines/flows/:flow/edit and /catalog/pipelines/flows/new
export const flowEditUrl = defineUrlSchema({
  view: oneOf(['editor', 'executions'], { default: 'editor' }),
  // sel=step:<step id> or sel=trigger:trigger: the node selected on the canvas.
  sel: selection(),
  // The open panel; `node` shows the details of the selected step.
  panel: oneOf(flowEditPanels),
  // The run shown over the canvas.
  run: text({ history: 'push' }),
  // The execution selected on the Executions tab.
  execution: text({ history: 'push' }),
})

export type FlowEditUrlState = UrlStateOf<typeof flowEditUrl.fields>

/** The id of the canvas node a link selects, or an empty string. */
export function selectedNode(state: FlowEditUrlState) {
  const chosen = state.sel
  if (chosen?.layer === 'trigger') return TRIGGER_ID
  return chosen?.layer === 'step' ? chosen.id : ''
}

export function nodeSelection(id: string) {
  if (!id) return undefined
  if (id === TRIGGER_ID) return { layer: 'trigger', id: 'trigger' }
  return { layer: 'step', id }
}
