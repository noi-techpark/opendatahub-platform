import { createState, type Readable } from '@opendatahub/auth'
import { createLocale } from '@opendatahub/i18n'
import { createResource } from '@opendatahub/identity'
import type { Me } from '@opendatahub/api'
import { afterEach, describe, expect, it, vi } from 'vitest'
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

function setup(
  answers: Record<string, Promise<Me> | Me> = {},
  canResume = false,
) {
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
      canResume: () => canResume,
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
    expect(localStorage.getItem('opendatahub.locale.account')).toBeNull()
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
      session: { subject, canResume: () => false, signInPending: () => false },
      identity: { me },
      controller,
      iam: { putPreferences: vi.fn() },
    })
    await settle()
    expect(controller.get()).toBe('it')
  })

  describe('on arrival', () => {
    const stale = () => {
      localStorage.setItem('opendatahub.locale.account', 'de')
      localStorage.setItem('opendatahub.locale.subject', 'ana')
    }
    const arrive = (subject: string, canResume: boolean, pending = false) => {
      const state = createState(subject)
      const me = createResource(async () => person('ana', 'de'))
      const controller = createLocale({ languages: ['en'], document: null })
      const release = vi.spyOn(controller, 'release')
      connectLocale({
        session: {
          subject: state,
          canResume: () => canResume,
          signInPending: () => pending,
        },
        identity: { me },
        controller,
        iam: { putPreferences: vi.fn() },
      })
      return { controller, release, state }
    }

    it('drops a language left by a lapsed session when no session is to come back', () => {
      stale()
      const { controller, release } = arrive('', false)
      expect(release).toHaveBeenCalledOnce()
      expect(controller.get()).toBe('en')
      expect(localStorage.getItem('opendatahub.locale.account')).toBeNull()
    })

    it('keeps it while a session is being resumed, and for the same person after it', async () => {
      stale()
      const { controller, release, state } = arrive('', true)
      expect(release).not.toHaveBeenCalled()
      expect(controller.get()).toBe('de')
      state.set('ana')
      await settle()
      expect(release).not.toHaveBeenCalled()
      expect(controller.get()).toBe('de')
    })

    it('keeps it on the callback page, where the marker is already cleared, for the same person', async () => {
      stale()
      const { controller, release, state } = arrive('', false, true)
      const heard = vi.fn()
      controller.subscribe(heard)
      expect(release).not.toHaveBeenCalled()
      expect(controller.get()).toBe('de')
      state.set('ana')
      await settle()
      expect(release).not.toHaveBeenCalled()
      expect(heard).not.toHaveBeenCalled()
      expect(controller.get()).toBe('de')
      expect(localStorage.getItem('opendatahub.locale.account')).toBe('de')
    })

    it('does not release a person restored at mount, and keeps their language', () => {
      stale()
      const { controller, release } = arrive('ana', false)
      expect(release).not.toHaveBeenCalled()
      expect(controller.get()).toBe('de')
    })

    it('drops it for a different person', () => {
      stale()
      const { controller } = arrive('bob', false)
      expect(controller.get()).toBe('en')
      expect(localStorage.getItem('opendatahub.locale.account')).toBeNull()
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
