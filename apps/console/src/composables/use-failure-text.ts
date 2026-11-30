import { useMessages } from '@opendatahub/i18n/vue'
import { loadFailureKey, type LoadFailure } from './load-failure.ts'

/** What a failed read says beyond "could not be loaded": the reason, and the details to report. */
export function useFailureText() {
  const { t } = useMessages()
  return (failure: LoadFailure | null) => ({
    reason: failure ? t(loadFailureKey(failure)) : undefined,
    detail: failure
      ? t('console.loadFailure.detail', { detail: failure.detail })
      : undefined,
  })
}
