import type { MessageKey } from '@opendatahub/i18n'
import { computed, ref, shallowRef, toValue, type MaybeRefOrGetter } from 'vue'
import { loadFlow, type FlowDoc } from '../flowdoc/index.ts'
import { ApiError } from '../api/result.ts'
import { mergeThreeWay } from '../components/pipelines/script/merge3.ts'
import {
  mapProblems,
  type MappedProblem,
} from '../components/pipelines/forms/problems.ts'
import { problemsOf } from './engine-problems.ts'
import type { FlowRevision } from './engine-types.ts'
import { latestFlowRevision, useSaveFlowRevision } from './use-engine.ts'

export interface EditorNotice {
  tone: 'info' | 'warning'
  key: MessageKey
  params: Record<string, string | number>
}

export const flowTemplate = `format: 1
name: my-flow
description: What the flow does.
target: distribution
steps:
  - id: probe
    kind: builtin
    uses: probe.http
    with: {url: "\${distribution.accessURL}"}
`

// The editing session of one flow. The document is the only copy of the text: the canvas, the
// forms and the YAML pane all read it and write the next one back. A revision is saved against
// the newest stored revision; a stale base (409) is resolved by reapplying the edits onto the
// newer revision or by taking the newer one.
export function useFlowEditor(name: MaybeRefOrGetter<string>) {
  const saving = useSaveFlowRevision()

  const doc = shallowRef<FlowDoc>(loadFlow(''))
  // The last text that parsed, shown by the canvas and forms while the YAML has a syntax error.
  const lastReadable = shallowRef<FlowDoc>(doc.value)
  const base = ref<{ revision?: number; content: string }>({ content: '' })
  // The error of the last refused save, for the view to put in words.
  const failure = shallowRef<unknown>()
  const notice = ref<EditorNotice>()
  const stale = ref<FlowRevision>()
  const saved = ref<FlowRevision>()
  // The problems of the last refused save, mapped onto the text that was sent.
  // False until a revision or the template was put in the editor.
  const loaded = ref(false)
  const refused = shallowRef<{ text: string; problems: MappedProblem[] }>()

  const dirty = computed(() => doc.value.text !== base.value.content)
  const broken = computed(() => doc.value.syntaxProblems.length > 0)
  const shown = computed(() => (broken.value ? lastReadable.value : doc.value))
  const rejected = computed(() =>
    refused.value?.text === doc.value.text ? refused.value.problems : [],
  )

  function adopt(next: FlowDoc) {
    doc.value = next
    if (next.syntaxProblems.length === 0 && next.definition !== null)
      lastReadable.value = next
  }

  function reset() {
    refused.value = undefined
    failure.value = undefined
    notice.value = undefined
    stale.value = undefined
  }

  function load(revision: FlowRevision | { content: string }) {
    reset()
    base.value = {
      content: revision.content,
      ...('revision' in revision ? { revision: revision.revision } : {}),
    }
    adopt(loadFlow(revision.content))
    loaded.value = true
  }

  // An edit from the canvas or a form: the document the edit produced.
  function setDoc(next: FlowDoc) {
    adopt(next)
  }

  // An edit in the YAML pane: the text is parsed again, and a syntax error keeps the last
  // readable document on show.
  function setText(text: string) {
    if (text === doc.value.text) return
    adopt(loadFlow(text))
  }

  // Puts another revision's YAML in the editor; the base stays the one saved against.
  function restore(content: string, from: number) {
    adopt(loadFlow(content))
    notice.value = {
      tone: 'info',
      key: 'backoffice.pipelines.flowEditor.notice.restored',
      params: { revision: from },
    }
  }

  function discard() {
    reset()
    adopt(loadFlow(base.value.content))
  }

  async function save(message: string, flowName = toValue(name)) {
    refused.value = undefined
    failure.value = undefined
    notice.value = undefined
    const sent = doc.value
    try {
      const outcome = await saving.mutateAsync({
        name: flowName,
        body: {
          content: sent.text,
          message,
          activate: false,
          ...(base.value.revision !== undefined
            ? { baseRevision: base.value.revision }
            : {}),
        },
      })
      saved.value = outcome.revision
      load(outcome.revision)
      notice.value = {
        tone: 'info',
        key: outcome.stored
          ? 'backoffice.pipelines.flowEditor.notice.stored'
          : 'backoffice.pipelines.flowEditor.notice.unchanged',
        params: { revision: outcome.revision.revision },
      }
      return outcome.revision
    } catch (error) {
      await explain(error, sent, flowName)
      return undefined
    }
  }

  async function explain(error: unknown, sent: FlowDoc, flowName: string) {
    failure.value = error
    if (error instanceof ApiError && error.status === 409) {
      try {
        stale.value = await latestFlowRevision(flowName)
      } catch (reading) {
        failure.value = reading
      }
      return
    }
    const problems = problemsOf(error)
    if (problems.length)
      refused.value = { text: sent.text, problems: mapProblems(sent, problems) }
  }

  // Applies this session's edits to the newer revision. Edits that touch the same lines as the
  // newer ones cannot be combined: the text is kept whole, now based on the newer revision, so
  // the diff shows exactly what a save would overwrite.
  function reapply() {
    const newer = stale.value
    if (!newer) return
    const merged = mergeThreeWay(
      base.value.content,
      doc.value.text,
      newer.content,
    )
    const mine = doc.value.text
    load(newer)
    if (merged !== null) {
      adopt(loadFlow(merged))
      notice.value = {
        tone: 'info',
        key: 'backoffice.pipelines.flowEditor.notice.reapplied',
        params: { revision: newer.revision },
      }
      return
    }
    adopt(loadFlow(mine))
    notice.value = {
      tone: 'warning',
      key: 'backoffice.pipelines.flowEditor.notice.conflict',
      params: { revision: newer.revision },
    }
  }

  function takeNewer() {
    if (stale.value) load(stale.value)
  }

  return {
    doc,
    shown,
    base,
    dirty,
    broken,
    loaded,
    failure,
    notice,
    stale,
    saved,
    rejected,
    saving: computed(() => saving.isPending.value),
    load,
    setDoc,
    setText,
    restore,
    discard,
    save,
    reapply,
    takeNewer,
  }
}
