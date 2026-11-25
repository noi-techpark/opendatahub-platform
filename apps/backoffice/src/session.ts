import { createSession, sessionOptions } from '@opendatahub/auth'
import { getConfig } from '@opendatahub/config'
import { createLocale, uiLocales } from '@opendatahub/i18n'
import { createIdentity } from '@opendatahub/identity'

export const config = getConfig()
export const locale = createLocale()
export const session = createSession(
  sessionOptions(config, {
    authorizeParams: () => ({ ui_locales: uiLocales(locale.get()) }),
  }),
)
export const identity = createIdentity({ session, config })
