import {
  createState,
  type Readable,
  type SessionStatus,
} from '@opendatahub/auth'
import { browserLocaleStorage, createLocale } from '@opendatahub/i18n'
import { createResource } from '@opendatahub/identity'
import type { Me } from '@opendatahub/api'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { languageCookie } from '../../test/support.ts'
import { connectLocale } from './connect.ts'

afterEach(() => localStorage.clear())

function person(subject: string, locale: string | null): Me {
  return {
    id: subject,
    username: subject,
    firstName: subject,
    lastName: '',
    name: subject,
    email: '',
    emailVerified: true,
    locale,
  }
}

function setup(answers: Record<string, Promise<Me> | Me> = {}) {
  const subject = createState('')
  const me = createResource(async () => {
    const answer = await answers[subject.get()]
    if (!answer) throw new Error('no answer')
    return answer
  })
  const controller = createLocale({ languages: ['en'], document: null })
  const spies = {
    release: vi.spyOn(controller, 'release'),
    signIn: vi.spyOn(controller, 'signIn'),
    adopt: vi.spyOn(controller, 'adopt'),
  }
  const order = () =>
    Object.entries(spies)
      .flatMap(([name, spy]) =>
        spy.mock.invocationCallOrder.map((at) => [at, name] as const),
      )
      .sort(([first], [second]) => first - second)
      .map(([, name]) => name)
  const putPreferences = vi.fn(
    async (preferences: { locale: string | null }) => preferences,
  )
  const onError = vi.fn()
  const link = connectLocale({
    session: {
      subject: subject as Readable<string>,
      status: createState<SessionStatus>('signed-out'),
      onLapse: () => () => {},
      hint: () => null,
      signInPending: () => false,
    },
    identity: { me },
    controller,
    iam: { putPreferences },
    onError,
  })
  Object.values(spies).forEach((spy) => spy.mockClear())
  return {
    subject,
    me,
    controller,
    order,
    spies,
    putPreferences,
    onError,
    link,
  }
}

async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

describe('connectLocale', () => {
  it('signs the controller in and adopts the language IAM holds', async () => {
    const { subject, controller } = setup({ ana: person('ana', 'de') })
    subject.set('ana')
    await settle()
    expect(controller.get()).toBe('de')
  })

  it('signs in the first person without a release, there is nobody to release', async () => {
    const { subject, order } = setup({ ana: person('ana', 'it') })
    subject.set('ana')
    await settle()
    expect(order()).toEqual(['signIn', 'adopt'])
  })

  it('releases before it signs in the next person', async () => {
    const { subject, order, spies } = setup({
      ana: person('ana', 'de'),
      bob: person('bob', 'it'),
    })
    subject.set('ana')
    await settle()
    Object.values(spies).forEach((spy) => spy.mockClear())
    subject.set('bob')
    await settle()
    expect(order()).toEqual(['release', 'signIn', 'adopt'])
  })

  it('ignores the answer for a person who has already left', async () => {
    let answer!: (me: Me) => void
    const slow = new Promise<Me>((resolve) => (answer = resolve))
    const { subject, controller } = setup({ ana: slow })
    subject.set('ana')
    await settle()
    subject.set('')
    answer(person('ana', 'de'))
    await settle()
    expect(controller.get()).toBe('en')
  })

  it('saves a switch made while signed in to IAM', async () => {
    const { subject, controller, putPreferences } = setup({
      ana: person('ana', 'de'),
    })
    subject.set('ana')
    await settle()
    controller.set('it')
    expect(putPreferences).toHaveBeenCalledExactlyOnceWith({ locale: 'it' })
  })

  it("keeps an anonymous visitor's choice in the browser only", () => {
    const { controller, putPreferences } = setup()
    controller.set('it')
    expect(putPreferences).not.toHaveBeenCalled()
    expect(localStorage.getItem('opendatahub.locale')).toBe('it')
  })

  it('does not save what IAM itself told it', async () => {
    const { subject, putPreferences } = setup({ ana: person('ana', 'de') })
    subject.set('ana')
    await settle()
    expect(putPreferences).not.toHaveBeenCalled()
  })

  it('hands a failed save to onError', async () => {
    const { subject, controller, putPreferences, onError } = setup({
      ana: person('ana', null),
    })
    const failure = new Error('IAM down')
    putPreferences.mockRejectedValueOnce(failure)
    subject.set('ana')
    await settle()
    controller.set('de')
    await settle()
    expect(onError).toHaveBeenCalledWith(failure)
  })

  it('gives the next person with no saved language the anonymous choice, not the last one', async () => {
    const { subject, controller } = setup({
      ana: person('ana', 'de'),
      bob: person('bob', null),
    })
    subject.set('ana')
    await settle()
    expect(controller.get()).toBe('de')
    subject.set('bob')
    await settle()
    expect(controller.get()).toBe('en')
  })

  it('saves one request at a time and only the latest choice after the one in flight', async () => {
    const { subject, controller, putPreferences } = setup({
      ana: person('ana', 'en'),
    })
    const release: Array<() => void> = []
    putPreferences.mockImplementation(
      (preferences) =>
        new Promise((resolve) => release.push(() => resolve(preferences))),
    )
    subject.set('ana')
    await settle()
    controller.set('it')
    controller.set('de')
    controller.set('it')
    await settle()
    expect(putPreferences.mock.calls.map(([body]) => body.locale)).toEqual([
      'it',
    ])
    release[0]!()
    await settle()
    expect(putPreferences.mock.calls.map(([body]) => body.locale)).toEqual([
      'it',
      'it',
    ])
    release[1]!()
    await settle()
    expect(putPreferences).toHaveBeenCalledTimes(2)
  })

  it('ends on the last choice whatever order the answers come in', async () => {
    const { subject, controller, putPreferences } = setup({
      ana: person('ana', 'en'),
    })
    const sent: string[] = []
    putPreferences.mockImplementation(async (preferences) => {
      await settle()
      sent.push(String(preferences.locale))
      return preferences
    })
    subject.set('ana')
    await settle()
    controller.set('it')
    controller.set('de')
    await settle()
    await settle()
    expect(sent.at(-1)).toBe('de')
  })

  it('drops a save that was waiting when the person changed', async () => {
    const { subject, controller, putPreferences } = setup({
      ana: person('ana', 'en'),
      bob: person('bob', 'en'),
    })
    let release!: () => void
    putPreferences.mockImplementation(
      (preferences) =>
        new Promise((resolve) => (release = () => resolve(preferences))),
    )
    subject.set('ana')
    await settle()
    controller.set('it')
    controller.set('de')
    subject.set('bob')
    release()
    await settle()
    expect(putPreferences).toHaveBeenCalledTimes(1)
  })

  it('tells the person when saving failed, until a save succeeds', async () => {
    const { subject, controller, putPreferences, link } = setup({
      ana: person('ana', null),
    })
    subject.set('ana')
    await settle()
    putPreferences.mockRejectedValueOnce(new Error('IAM down'))
    controller.set('de')
    await settle()
    expect(link.saveFailed.get()).toBe(true)
    link.retry()
    await settle()
    expect(putPreferences).toHaveBeenLastCalledWith({ locale: 'de' })
    expect(link.saveFailed.get()).toBe(false)
  })

  it('does not carry a failure over to the next person', async () => {
    const { subject, controller, putPreferences, link } = setup({
      ana: person('ana', null),
      bob: person('bob', null),
    })
    subject.set('ana')
    await settle()
    putPreferences.mockRejectedValueOnce(new Error('IAM down'))
    controller.set('de')
    await settle()
    subject.set('bob')
    await settle()
    expect(link.saveFailed.get()).toBe(false)
  })

  it('follows a person who is already signed in when it connects', async () => {
    const subject = createState('ana')
    const me = createResource(async () => person('ana', 'it'))
    const controller = createLocale({ languages: ['en'], document: null })
    connectLocale({
      session: {
        subject,
        status: createState<SessionStatus>('signed-out'),
        onLapse: () => () => {},
        hint: () => null,
        signInPending: () => false,
      },
      identity: { me },
      controller,
      iam: { putPreferences: vi.fn() },
    })
    await settle()
    expect(controller.get()).toBe('it')
  })

  it('adopts the answer a person who arrived signed in already has, without asking again', async () => {
    const subject = createState('ana')
    const read = vi.fn(async () => person('ana', 'it'))
    const me = createResource(read)
    await me.load()
    const controller = createLocale({ languages: ['en'], document: null })
    connectLocale({
      session: {
        subject,
        status: createState<SessionStatus>('signed-out'),
        onLapse: () => () => {},
        hint: () => null,
        signInPending: () => false,
      },
      identity: { me },
      controller,
      iam: { putPreferences: vi.fn() },
    })
    expect(controller.get()).toBe('it')
    expect(read).toHaveBeenCalledOnce()
  })

  describe('on arrival', () => {
    // What is left in the shared cookie by a person whose session has lapsed.
    let shared = languageCookie()
    beforeEach(() => {
      shared = languageCookie()
    })
    const stale = () => shared.set('de')
    const arrive = (
      subject: string,
      pending = false,
      initial: SessionStatus = 'signed-out',
    ) => {
      const state = createState(subject)
      const status = createState<SessionStatus>(initial)
      const lapse = new Set<() => void>()
      const hinted = { value: initial === 'checking' ? 'nonce' : null }
      const me = createResource(async () => person('ana', 'de'))
      const controller = createLocale({
        languages: ['en'],
        document: null,
        storage: browserLocaleStorage(undefined, shared),
      })
      const release = vi.spyOn(controller, 'release')
      connectLocale({
        session: {
          subject: state,
          status,
          onLapse: (listener: () => void) => {
            lapse.add(listener)
            return () => lapse.delete(listener)
          },
          hint: () => hinted.value,
          signInPending: () => pending,
        },
        identity: { me },
        controller,
        iam: { putPreferences: vi.fn() },
      })
      return { controller, release, state, status, lapse, hinted }
    }

    it('drops a language left by a lapsed session', () => {
      stale()
      const { controller, release } = arrive('')
      expect(release).toHaveBeenCalledOnce()
      expect(controller.get()).toBe('en')
      expect(shared.get()).toBeNull()
    })

    it('keeps it while a hint says a session is alive and Keycloak has not answered, for the same person after it', async () => {
      stale()
      const { controller, release, state } = arrive('', false, 'checking')
      expect(release).not.toHaveBeenCalled()
      expect(controller.get()).toBe('de')
      state.set('ana')
      await settle()
      expect(release).not.toHaveBeenCalled()
      expect(controller.get()).toBe('de')
    })

    it('keeps it when Keycloak could not be asked: that is no answer that nobody is coming', () => {
      stale()
      const { controller, release, status } = arrive('', false, 'checking')
      status.set('signed-out')
      expect(release).not.toHaveBeenCalled()
      expect(controller.get()).toBe('de')
    })

    it('drops it when the status turns signed out with the hint gone, as when the person signed out while it was checked', () => {
      stale()
      const { controller, release, status, hinted } = arrive(
        '',
        false,
        'checking',
      )
      hinted.value = null
      status.set('signed-out')
      expect(release).toHaveBeenCalledOnce()
      expect(controller.get()).toBe('en')
    })

    it('drops it once Keycloak says the hinted session is gone', () => {
      stale()
      const { controller, release, lapse } = arrive('', false, 'checking')
      lapse.forEach((listener) => listener())
      expect(release).toHaveBeenCalledOnce()
      expect(controller.get()).toBe('en')
      expect(shared.get()).toBeNull()
    })

    it('keeps it on the callback page, while a sign-in is being completed, for the same person', async () => {
      stale()
      const { controller, release, state } = arrive('', true)
      const heard = vi.fn()
      controller.subscribe(heard)
      expect(release).not.toHaveBeenCalled()
      expect(controller.get()).toBe('de')
      state.set('ana')
      await settle()
      expect(release).not.toHaveBeenCalled()
      expect(heard).not.toHaveBeenCalled()
      expect(controller.get()).toBe('de')
      expect(shared.get()).toBe('de')
    })

    it('does not release a person who is signed in at mount, and keeps their language', () => {
      stale()
      const { controller, release } = arrive('ana')
      expect(release).not.toHaveBeenCalled()
      expect(controller.get()).toBe('de')
    })
  })

  describe('a switch made while a hint says a session is alive and nobody is confirmed', () => {
    function expected() {
      // What an earlier test's late answer wrote must not decide this one.
      localStorage.clear()
      const subject = createState('')
      const status = createState<SessionStatus>('checking')
      const hinted = { value: 'nonce' as string | null }
      const me = createResource(async () => person('ana', 'it'))
      const controller = createLocale({ languages: ['en'], document: null })
      const putPreferences = vi.fn(
        async (preferences: { locale: string | null }) => preferences,
      )
      connectLocale({
        session: {
          subject,
          status,
          onLapse: () => () => {},
          hint: () => null,
          signInPending: () => false,
        },
        identity: { me },
        controller,
        iam: { putPreferences },
      })
      return { subject, status, controller, putPreferences, hinted }
    }

    it('is the person’s: kept off the anonymous slot, saved to IAM once they arrive, and outranking IAM’s answer', async () => {
      const { subject, controller, putPreferences } = expected()
      controller.set('de')
      expect(localStorage.getItem('opendatahub.locale')).toBeNull()
      await settle()
      expect(putPreferences).not.toHaveBeenCalled()
      subject.set('ana')
      await settle()
      expect(putPreferences).toHaveBeenCalledExactlyOnceWith({ locale: 'de' })
      expect(controller.get()).toBe('de')
    })

    it('lets later switches work once the expectation ended because Keycloak could not be asked', async () => {
      const { status, controller } = expected()
      controller.set('de')
      status.set('signed-out')
      controller.set('en')
      expect(controller.get()).toBe('en')
      controller.set('it')
      expect(controller.get()).toBe('it')
    })

    it('is dropped if nobody comes, and not saved for whoever signs in next', async () => {
      const { subject, status, controller, putPreferences } = expected()
      controller.set('de')
      status.set('signed-out')
      subject.set('bob')
      await settle()
      expect(putPreferences).not.toHaveBeenCalled()
      expect(controller.get()).toBe('it')
    })
  })

  it('stops following', async () => {
    const { subject, controller, link } = setup({
      ana: person('ana', 'de'),
    })
    link.stop()
    subject.set('ana')
    await settle()
    expect(controller.get()).toBe('en')
  })
})
