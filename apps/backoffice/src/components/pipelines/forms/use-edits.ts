import { useMessages } from '@opendatahub/i18n/vue'
import { reactive } from 'vue'
import { FlowEditError, type FlowDoc } from '../../../flowdoc/index.ts'
import { sayError } from '../../../flowdoc/message.ts'

// Runs document edits for a form: the new document goes out through `emit`, and the message of
// a refused edit is kept under the field it came from until that field is edited again.
export function useEdits(emit: (flow: FlowDoc) => void) {
  const { t } = useMessages()
  const errors = reactive<Record<string, string>>({})

  function clear(key: string) {
    delete errors[key]
  }

  function fail(key: string, message: string) {
    errors[key] = message
  }

  function apply(key: string, edit: () => FlowDoc): boolean {
    try {
      const next = edit()
      clear(key)
      emit(next)
      return true
    } catch (error) {
      if (error instanceof FlowEditError) {
        errors[key] = sayError(error, t)
        return false
      }
      throw error
    }
  }

  return { errors, apply, fail, clear }
}
