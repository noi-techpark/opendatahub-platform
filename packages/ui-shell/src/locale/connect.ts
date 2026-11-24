import type { IamClient, Me } from '@opendatahub/api'
import { createState, type Readable, type Session } from '@opendatahub/auth'
import { isLocale, type Locale, type LocaleController } from '@opendatahub/i18n'
import type { Identity } from '@opendatahub/identity'

export interface LocaleConnection {
  session: Pick<Session, 'subject' | 'canResume' | 'signInPending'>
  identity: Pick<Identity, 'me'>
  controller: LocaleController
  iam: Pick<IamClient, 'putPreferences'>
  /** Hears every failed save, for the log; the person is told through `saveFailed`. */
  onError?: (error: unknown) => void
}

export interface LocaleLink {
  /** True while the last save of the language to IAM failed; the page shows it as chosen. */
  saveFailed: Readable<boolean>
  /** Saves the language again, after a failure. */
  retry(): void
  stop(): void
}

function preferenceOf(me: Me): Locale | null {
  return isLocale(me.locale) ? me.locale : null
}

/**
 * Keeps the language of the page and the one IAM holds for the signed-in person in step. A new
 * person releases the controller before it signs in, so the language of the one before never
 * reaches them; then IAM's answer is adopted. A switch made while signed in is saved to IAM, one
 * request at a time and only the latest choice after the one in flight, so the order of the
 * answers cannot decide which language IAM ends up with.
 */
export function connectLocale({
  session,
  identity,
  controller,
  iam,
  onError = console.error,
}: LocaleConnection): LocaleLink {
  const saveFailed = createState(false)
  let pending: Locale | null = null
  let saving = false
  // Counts the people who came; a save that was sent for one of them says nothing to the next.
  let era = 0

  async function drain(): Promise<void> {
    saving = true
    while (pending !== null) {
      const locale = pending
      const sentIn = era
      pending = null
      try {
        await iam.putPreferences({ locale })
        if (sentIn === era) saveFailed.set(false)
      } catch (error) {
        if (sentIn === era) saveFailed.set(true)
        onError(error)
      }
    }
    saving = false
  }

  function save(locale: Locale): void {
    pending = locale
    if (!saving) void drain()
  }

  async function adoptFor(subject: string): Promise<void> {
    await identity.me.load()
    if (session.subject.get() !== subject) return
    const me = identity.me.data.get()
    if (me) controller.adopt(preferenceOf(me))
  }

  // Anonymous on arrival with no session to come back to means a language left by a lapsed one
  // may still be stored: drop it. With a session to resume, or a sign-in whose answer is being
  // completed (the callback page, where the resume marker is already cleared), the person it was
  // kept for may be about to return; the page keeps it until they do or the callback fails.
  function arrive(subject: string): void {
    if (subject === '' && !session.canResume() && !session.signInPending()) {
      controller.release()
    }
    if (subject !== '') begin(subject, false)
  }

  function begin(subject: string, replacing: boolean): void {
    era++
    pending = null
    saveFailed.set(false)
    // Another person must not inherit the one before; the same person restored keeps their language.
    if (replacing) controller.release()
    controller.signIn(subject)
    void adoptFor(subject)
  }

  let followed = session.subject.get()

  function follow(subject: string): void {
    const replacing = followed !== ''
    followed = subject
    if (subject !== '') return begin(subject, replacing)
    era++
    pending = null
    saveFailed.set(false)
    controller.release()
  }

  const stopSubject = session.subject.subscribe(follow)
  const stopChange = controller.onChange((locale, { signedIn }) => {
    if (signedIn) save(locale)
  })
  arrive(followed)

  return {
    saveFailed,
    retry: () => controller.persist(),
    stop() {
      stopSubject()
      stopChange()
    },
  }
}
