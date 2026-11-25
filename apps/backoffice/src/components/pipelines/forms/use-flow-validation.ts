import {
  computed,
  onScopeDispose,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import { errorText } from '../../../api/error-text.ts'
import type { FlowDoc } from '../../../flowdoc/index.ts'
import type { FlowValidation } from '../../../composables/engine-types.ts'
import { mapProblems, type MappedProblem } from './problems.ts'

export type Validate = (
  content: string,
  signal: AbortSignal,
) => Promise<FlowValidation>

export interface FlowValidationOptions {
  validate: Validate
  /** The page's translator, for the text of a failed request. */
  t: Parameters<typeof errorText>[1]
  delayMs?: number
  enabled?: MaybeRefOrGetter<boolean>
}

interface Outcome {
  text: string
  valid: boolean
  problems: MappedProblem[]
}

export const VALIDATION_DELAY_MS = 500

// Validates the flow text after the author stops typing. Only the newest answer counts: a slower
// answer for older text is dropped, and the problems stay the last ones received while the next
// request is out, so the list does not flicker.
export function useFlowValidation(
  flow: MaybeRefOrGetter<FlowDoc>,
  options: FlowValidationOptions,
) {
  const outcome = shallowRef<Outcome | null>(null)
  const pending = ref(false)
  const failure = ref('')
  let timer: ReturnType<typeof setTimeout> | undefined
  let controller: AbortController | undefined
  let latest = 0

  function cancel() {
    clearTimeout(timer)
    timer = undefined
    controller?.abort()
    controller = undefined
  }

  async function run(document: FlowDoc) {
    cancel()
    const ticket = ++latest
    const current = new AbortController()
    controller = current
    pending.value = true
    try {
      const answer = await options.validate(document.text, current.signal)
      if (ticket !== latest) {
        return
      }
      outcome.value = {
        text: document.text,
        valid: answer.valid,
        problems: mapProblems(document, answer.problems),
      }
      failure.value = ''
    } catch (error) {
      if (ticket !== latest || current.signal.aborted) {
        return
      }
      failure.value = errorText(error, options.t)
    } finally {
      if (ticket === latest) {
        pending.value = false
      }
    }
  }

  function schedule(document: FlowDoc, immediate: boolean) {
    cancel()
    latest++
    if (toValue(options.enabled ?? true) === false) {
      pending.value = false
      return
    }
    pending.value = true
    if (immediate) {
      void run(document)
      return
    }
    timer = setTimeout(
      () => void run(document),
      options.delayMs ?? VALIDATION_DELAY_MS,
    )
  }

  let first = true
  watch(
    () => toValue(flow).text,
    () => {
      schedule(toValue(flow), first)
      first = false
    },
    { immediate: true },
  )

  onScopeDispose(() => {
    latest++
    cancel()
  })

  return {
    problems: computed(() => outcome.value?.problems ?? []),
    valid: computed(() => outcome.value?.valid ?? null),
    pending,
    failure,
    // The problems describe older text than the editor holds now.
    stale: computed(
      () => outcome.value !== null && outcome.value.text !== toValue(flow).text,
    ),
    validateNow: () => schedule(toValue(flow), true),
  }
}
