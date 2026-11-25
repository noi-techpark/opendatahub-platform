import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch, type Ref } from 'vue'
import { errorText } from '../api/error-text.ts'
import type { Errors } from '../catalog/forms.ts'

interface EditorOptions<Source, Draft, Input> {
  source: Ref<Source | undefined>
  toDraft: (source?: Source) => Draft
  validate: (draft: Draft) => Errors
  toInput: (draft: Draft) => Input
  save: (draft: Draft, input: Input) => Promise<unknown>
}

/**
 * The draft is rebuilt whenever the loaded entity changes, so a save that returns the stored
 * entity also resets the dirty state.
 */
export function useEditor<Source, Draft, Input>(
  options: EditorOptions<Source, Draft, Input>,
) {
  const { t } = useMessages()
  const draft = ref(options.toDraft(options.source.value)) as Ref<Draft>
  const baseline = ref(JSON.stringify(draft.value))
  const errors = ref<Errors>({})
  const saved = ref(false)
  const failure = ref('')
  const saving = ref(false)

  function reset() {
    draft.value = options.toDraft(options.source.value)
    baseline.value = JSON.stringify(draft.value)
    errors.value = {}
  }

  watch(options.source, reset)

  const dirty = computed(() => JSON.stringify(draft.value) !== baseline.value)

  async function save() {
    saved.value = false
    failure.value = ''
    errors.value = options.validate(draft.value)
    if (Object.keys(errors.value).length) {
      failure.value = t('backoffice.editor.fixFields')
      return false
    }
    saving.value = true
    try {
      await options.save(draft.value, options.toInput(draft.value))
      baseline.value = JSON.stringify(draft.value)
      saved.value = true
      return true
    } catch (error) {
      failure.value = errorText(error, t)
      return false
    } finally {
      saving.value = false
    }
  }

  return { draft, errors, saved, failure, saving, dirty, save, reset }
}
