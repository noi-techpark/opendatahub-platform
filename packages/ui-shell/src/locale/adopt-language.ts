import type { Me } from '@opendatahub/api'
import type { Session } from '@opendatahub/auth'
import { isLocale, type Locale, type LocaleController } from '@opendatahub/i18n'
import type { Identity } from '@opendatahub/identity'

export interface LanguageSource {
  session: Pick<Session, 'subject'>
  identity: Pick<Identity, 'me'>
  controller: Pick<LocaleController, 'adopt'>
}

function preferenceOf(me: Me): Locale | null {
  return isLocale(me.locale) ? me.locale : null
}

/** Adopts the language IAM's answer holds, unless `subject` is no longer the person signed in. */
export function adoptLoaded(
  { session, identity, controller }: LanguageSource,
  subject: string,
): void {
  if (session.subject.get() !== subject) return
  const me = identity.me.data.get()
  if (me) controller.adopt(preferenceOf(me))
}

/** Reads what IAM says about `subject` and adopts the language it holds for them. */
export async function adoptLanguage(
  source: LanguageSource,
  subject: string,
): Promise<void> {
  await source.identity.me.load()
  adoptLoaded(source, subject)
}
