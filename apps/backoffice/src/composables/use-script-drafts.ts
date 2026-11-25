import { shallowRef } from 'vue'

export interface ScriptDraft {
  content: string
  // The revision the draft was edited from.
  baseRevision: number
}

// Unsaved script edits, kept for as long as the page lives so the flow editor can test-run them
// after the script editor was left. Memory only: a reload starts from the stored revisions.
const drafts = shallowRef<Record<string, ScriptDraft>>({})

export function useScriptDrafts() {
  return {
    all: drafts,
    get: (name: string): ScriptDraft | undefined => drafts.value[name],
    set(name: string, draft: ScriptDraft) {
      drafts.value = { ...drafts.value, [name]: draft }
    },
    clear(name: string) {
      if (!(name in drafts.value)) return
      const rest = { ...drafts.value }
      delete rest[name]
      drafts.value = rest
    },
  }
}

export function resetScriptDrafts() {
  drafts.value = {}
}
