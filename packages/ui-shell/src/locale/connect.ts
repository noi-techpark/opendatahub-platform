import type { IamClient } from '@opendatahub/api'
import { createState, type Readable, type Session } from '@opendatahub/auth'
import type { Locale, LocaleController } from '@opendatahub/i18n'
import type { Identity } from '@opendatahub/identity'
import { adoptLanguage, adoptLoaded } from './adopt-language.ts'

export interface LocaleConnection {
  session: Pick<
    Session,
    'subject' | 'status' | 'hint' | 'onLapse' | 'signInPending'
  >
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

/**
 * Keeps the language of the page and the one IAM holds for the signed-in person in step. A new
 * person releases the controller before it signs in, so the language of the one before never
 * reaches them; then IAM's answer is adopted. A switch made while signed in is saved to IAM, one
 * request at a time and only the latest choice after the one in flight, so the order of the
 * answers cannot decide which language IAM ends up with. A switch made while a hint says a
 * session is alive and nobody is confirmed yet is the expected person's: it waits for them, is
 * saved as theirs and outranks IAM's answer, and is dropped if nobody comes.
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
    if (session.subject.get() !== '' && !saving) void drain()
  }

  const source = { session, identity, controller }

  // Anonymous on arrival means a language left by a lapsed session may still be stored: drop it.
  // While a hint says a session is alive and Keycloak has not answered, or on the callback page
  // while a sign-in's answer is being completed, the person it was kept for may be about to
  // return; the page keeps it until they do, or the check or the callback says they will not.
  function arrive(subject: string): void {
    if (
      subject === '' &&
      session.status.get() !== 'checking' &&
      !session.signInPending()
    ) {
      controller.release()
    }
    if (subject !== '') begin(subject, false)
  }

  function begin(subject: string, replacing: boolean): void {
    era++
    // What was switched while the person was only expected is theirs; anything else is not this one's.
    if (replacing) pending = null
    saveFailed.set(false)
    // Another person must not inherit the one before; the same person arriving again keeps their language.
    if (replacing) controller.release()
    controller.signIn()
    if (pending !== null && !saving) void drain()
    // A person who arrived signed in, as when the check found them after the page was drawn, has their answer already.
    if (!replacing && identity.me.status.get() === 'ready') {
      adoptLoaded(source, subject)
    } else {
      void adoptLanguage(source, subject)
    }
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
  // Keycloak answered that nobody is coming back, or the person signed out meanwhile: what was
  // kept for them goes. A Keycloak that could not be asked is no answer, and the hint stays: the
  // language stays too, but nobody is expected any more.
  const stopLapse = session.onLapse(() => controller.release())
  const stopStatus = session.status.subscribe((status) => {
    if (status !== 'signed-out' || session.subject.get() !== '') return
    pending = null
    if (session.hint() === null) controller.release()
    else controller.stopExpecting()
  })
  if (session.status.get() === 'checking') controller.expect()
  const stopChange = controller.onChange((locale, { signedIn }) => {
    if (signedIn) save(locale)
  })
  arrive(followed)

  return {
    saveFailed,
    retry: () => controller.persist(),
    stop() {
      stopSubject()
      stopLapse()
      stopStatus()
      stopChange()
    },
  }
}
