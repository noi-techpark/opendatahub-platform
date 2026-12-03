import { getConfig } from '@opendatahub/config'
import { createAppSession } from '@opendatahub/ui-shell'

export const config = getConfig()
export const {
  controller: locale,
  session,
  identity,
  checkSession,
} = createAppSession(config, { announceUnreachable: true })
