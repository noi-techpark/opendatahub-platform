import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { errorText } from '../api/error-text.ts'
import { mergeThreeWay } from '../components/pipelines/script/merge3.ts'
import { ApiError, result } from '../api/result.ts'
import { problemsOf } from './engine-problems.ts'
import type { ScriptRevision, ValidationProblem } from './engine-types.ts'
import { engine, useSaveScriptRevision } from './use-engine.ts'
import { useScriptDrafts } from './use-script-drafts.ts'

export interface EditorNotice {
  tone: 'info' | 'warning'
  text: string
}

// The newest stored revision, the one a save must name as its base; none when the script has none.
export async function latestScriptRevision(name: string) {
  const page = result(
    await engine.GET('/orchestrator/scripts/{script}/revisions', {
      params: { path: { script: name }, query: { pagesize: 1 } },
    }),
  )
  const newest = page.items[0]
  if (!newest) return undefined
  return result(
    await engine.GET('/orchestrator/scripts/{script}/revisions/{revision}', {
      params: { path: { script: name, revision: newest.revision } },
    }),
  )
}

// The editing session of one script: the text, the revision it started from, and what a save
// answered. A revision is saved against that base, and a stale base (409) is resolved by
// reapplying the edits onto the newer revision or by taking the newer one.
export function useScriptEditor(name: MaybeRefOrGetter<string>) {
  const { t } = useMessages()
  const saving = useSaveScriptRevision()
  const drafts = useScriptDrafts()

  const text = ref('')
  const base = ref<{ revision?: number; content: string }>({ content: '' })
  const problems = ref<ValidationProblem[]>([])
  const failure = ref('')
  const notice = ref<EditorNotice>()
  const stale = ref<ScriptRevision>()
  const saved = ref<ScriptRevision>()

  const dirty = computed(() => text.value !== base.value.content)

  function reset() {
    problems.value = []
    failure.value = ''
    notice.value = undefined
    stale.value = undefined
  }

  // Starts editing from a stored revision, or from a template when there is none. A draft left
  // by an earlier visit to the same revision is taken back.
  function load(revision: ScriptRevision | { content: string }) {
    reset()
    base.value = {
      content: revision.content,
      ...('revision' in revision ? { revision: revision.revision } : {}),
    }
    const kept = 'revision' in revision ? drafts.get(toValue(name)) : undefined
    const keep =
      kept !== undefined &&
      'revision' in revision &&
      kept.baseRevision === revision.revision
    text.value = keep ? kept.content : revision.content
  }

  // The flow editor test-runs this text in place of the stored revisions.
  watch([text, base], () => {
    const script = toValue(name)
    const revision = base.value.revision
    if (!script || revision === undefined) return
    if (text.value === base.value.content) drafts.clear(script)
    else drafts.set(script, { content: text.value, baseRevision: revision })
  })

  // Puts another revision's source in the editor; the base stays the one saved against.
  function restore(content: string, from: number) {
    text.value = content
    notice.value = {
      tone: 'info',
      text: t('backoffice.pipelines.scriptEditor.notice.restored', {
        revision: from,
      }),
    }
  }

  function discard() {
    reset()
    text.value = base.value.content
  }

  async function save(
    message: string,
    language: ScriptRevision['language'],
    activate = false,
  ) {
    problems.value = []
    failure.value = ''
    notice.value = undefined
    try {
      const outcome = await saving.mutateAsync({
        name: toValue(name),
        body: {
          language,
          content: text.value,
          message,
          activate,
          ...(base.value.revision !== undefined
            ? { baseRevision: base.value.revision }
            : {}),
        },
      })
      saved.value = outcome.revision
      load(outcome.revision)
      notice.value = {
        tone: 'info',
        text: t(
          outcome.stored
            ? 'backoffice.pipelines.scriptEditor.notice.stored'
            : 'backoffice.pipelines.scriptEditor.notice.unchanged',
          { revision: outcome.revision.revision },
        ),
      }
      return outcome.revision
    } catch (error) {
      await explain(error)
      return undefined
    }
  }

  async function explain(error: unknown) {
    failure.value = errorText(error, t)
    if (error instanceof ApiError && error.status === 409) {
      try {
        stale.value = await latestScriptRevision(toValue(name))
        if (!stale.value)
          failure.value = t(
            'backoffice.pipelines.scriptEditor.notice.noRevision',
            {
              name: toValue(name),
            },
          )
      } catch (reading) {
        failure.value = errorText(reading, t)
      }
      return
    }
    problems.value = problemsOf(error)
  }

  // Applies this session's edits to the newer revision. Edits that touch the same lines as the
  // newer ones cannot be combined: the text is kept whole, now based on the newer revision, so
  // the changes view shows exactly what a save would overwrite.
  function reapply() {
    const newer = stale.value
    if (!newer) return
    const merged = mergeThreeWay(base.value.content, text.value, newer.content)
    const mine = text.value
    load(newer)
    if (merged !== null) {
      text.value = merged
      notice.value = {
        tone: 'info',
        text: t('backoffice.pipelines.scriptEditor.notice.reapplied', {
          revision: newer.revision,
        }),
      }
      return
    }
    text.value = mine
    notice.value = {
      tone: 'warning',
      text: t('backoffice.pipelines.scriptEditor.notice.overlap', {
        revision: newer.revision,
      }),
    }
  }

  function takeNewer() {
    if (stale.value) load(stale.value)
  }

  return {
    text,
    base,
    dirty,
    problems,
    failure,
    notice,
    stale,
    saved,
    saving: computed(() => saving.isPending.value),
    load,
    restore,
    discard,
    save,
    reapply,
    takeNewer,
  }
}
