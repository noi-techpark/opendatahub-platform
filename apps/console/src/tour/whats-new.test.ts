import type { TourStep } from 'opendatahub-vue-design'
import { whenTourStepsPresent } from 'opendatahub-vue-design/tour-testing'
import type { SessionStatus } from '@opendatahub/auth'
import {
  stubScreenWidth,
  whatsNewCrossingProblems,
} from '@opendatahub/ui-shell/testing'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../App.vue'
import { createAppRouter } from '../router/index.ts'
import { appPlugins, catalogAccess, config } from '../../test/support.ts'
import { whatsNewTour } from './whats-new.ts'

const tour = whatsNewTour(() => 'signed-in')
const steps: readonly TourStep[] = tour.steps

async function openAt(path: string, signedIn = true) {
  // The dashboard's widgets read the catalog; the tour needs only the page around them.
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 503 })),
  )
  const router = createAppRouter()
  await router.push(path)
  const wrapper = mount(App, {
    props: { config },
    global: {
      plugins: [...appPlugins({ signedIn, access: [catalogAccess] }), router],
    },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, router }
}

// The sign-in guard shows to a visitor without a session, the reveal only after a token was made.
const signedInPages = steps.filter(
  (candidate) =>
    candidate.target !== undefined &&
    !['token-sign-in', 'token-reveal'].includes(candidate.id),
)

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
  localStorage.clear()
  sessionStorage.clear()
})

describe("the console's What's new steps", () => {
  it.each(signedInPages.map((candidate) => [candidate.id, candidate] as const))(
    '%s points at its own target on its page on a desktop',
    async (id, candidate) => {
      stubScreenWidth(1280)
      const { wrapper } = await openAt(String(candidate.url))
      const [found] = await whenTourStepsPresent(tour, [id])
      expect(found!.target).toBeDefined()
      wrapper.unmount()
    },
  )

  it.each(
    signedInPages
      .filter((candidate) => candidate.opener !== undefined)
      .map((candidate) => [candidate.id, candidate] as const),
  )('%s points at its opener on a phone', async (id, candidate) => {
    stubScreenWidth(390)
    const { wrapper } = await openAt(String(candidate.url))
    const [found] = await whenTourStepsPresent(tour, [id])
    expect(found!.opener).toBeDefined()
    wrapper.unmount()
  })

  it('points a visitor without a session at Sign in', async () => {
    stubScreenWidth(1280)
    const { wrapper } = await openAt('/credentials/new', false)
    const [found] = await whenTourStepsPresent(tour, ['token-sign-in'])
    expect(found!.target).toBeDefined()
    wrapper.unmount()
  })

  it.each([
    ['signed-out', false],
    ['checking', false],
    ['signed-in', true],
  ] as const)(
    'skips the sign-in step at once for a session that is %s: %s',
    (status: SessionStatus, skipped) => {
      const signIn: TourStep = whatsNewTour(() => status).steps[0]!
      const context = {
        language: 'en',
        url: new URL('https://console.example/credentials/new'),
      }
      expect(signIn.skipIf!(context)).toBe(skipped)
      expect(signIn.onMissing).toBe('skip')
    },
  )

  it('points at the reveal dialog once a token was created', async () => {
    stubScreenWidth(1280)
    const { wrapper } = await openAt('/credentials/new')
    await wrapper.get('[data-tour="token-name"] input').setValue('Tour test')
    await wrapper.get('form').trigger('submit')
    const [found] = await whenTourStepsPresent(tour, ['token-reveal'])
    expect(found!.target).toBeDefined()
    wrapper.unmount()
  })

  it('meets the other app at the crossings both declare', () => {
    expect(whatsNewCrossingProblems(tour, 'console')).toEqual([])
  })

  it('lets a typing step wait for Next: no key the person types moves the tour on', () => {
    const typing = steps.filter((step) => ['token-name'].includes(step.id))
    expect(typing.map((step) => [step.id, step.advanceOn])).toEqual([
      ['token-name', undefined],
    ])
  })
})
