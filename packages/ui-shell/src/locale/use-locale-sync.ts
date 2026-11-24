import { createIamClient } from '@opendatahub/api'
import { readableRef, useSession } from '@opendatahub/auth/vue'
import type { AppConfig } from '@opendatahub/config'
import { useLocaleController } from '@opendatahub/i18n/vue'
import { useIdentity } from '@opendatahub/identity/vue'
import { onScopeDispose } from 'vue'
import { connectLocale } from './connect.ts'

/**
 * Connects the locale to the session and to IAM for as long as the calling scope lives, and says
 * whether the last save of the language failed.
 */
export function useLocaleSync(config: Pick<AppConfig, 'iamUrl'>) {
  const session = useSession()
  const link = connectLocale({
    session,
    identity: useIdentity(),
    controller: useLocaleController(),
    iam: createIamClient(config, { fetch: session.fetch }),
  })
  onScopeDispose(link.stop)
  return { saveFailed: readableRef(link.saveFailed), retry: link.retry }
}
