import {
  defineUrlSchema,
  int,
  oneOf,
  selection,
  type UrlStateOf,
} from 'opendatahub-vue-design/url-state'

// URL schema of /catalog/pipelines/flows/:flow and /catalog/pipelines/scripts/:script
export const revisionsUrl = defineUrlSchema({
  // sel=revision:<number>: the revision whose panel is open.
  sel: selection(),
  // What the panel shows of the selected revision: its change or its source.
  panel: oneOf(['diff', 'source'], { default: 'diff' }),
  // The revision a diff compares with; absent, the parent.
  against: int({ min: 1 }),
  // The page of the revision history.
  page: int({ min: 1, default: 1 }),
})

export type RevisionsUrlState = UrlStateOf<typeof revisionsUrl.fields>

export function selectedRevision(state: RevisionsUrlState) {
  const chosen = state.sel
  if (chosen?.layer !== 'revision') return undefined
  const revision = Number(chosen.id)
  return Number.isInteger(revision) && revision > 0 ? revision : undefined
}

export function revisionSelection(revision: number) {
  return { layer: 'revision', id: String(revision) }
}
