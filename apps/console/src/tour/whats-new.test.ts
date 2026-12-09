import type { TourStep } from 'opendatahub-vue-design'
import type { SessionStatus } from '@opendatahub/auth'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../App.vue'
import { createAppRouter } from '../router/index.ts'
import { appPlugins, catalogAccess, config } from '../../test/support.ts'
import { whatsNewTour } from './whats-new.ts'

const steps: readonly TourStep[] = whatsNewTour(() => 'signed-in').steps

function screen(width: number) {
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches:
          (query.includes('min-width: 1024px') && width >= 1024) ||
          (query.includes('min-width: 768px') && width >= 768),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
}

const selectors = (list: TourStep['target']) =>
  list === undefined ? [] : typeof list === 'string' ? [list] : [...list]

const present = (list: TourStep['target']) =>
  selectors(list).some((selector) => document.querySelector(selector))

async function settle() {
  await flushPromises()
  await new Promise((resolve) => setTimeout(resolve, 20))
  await flushPromises()
}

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
  await settle()
  return { wrapper, router }
}

const step = (id: string) => steps.find((candidate) => candidate.id === id)!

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
    '%s points at an element of its page on a desktop',
    async (_id, candidate) => {
      screen(1280)
      const { wrapper } = await openAt(String(candidate.url))
      await vi.waitFor(() => expect(present(candidate.target)).toBe(true))
      wrapper.unmount()
    },
  )

  it.each(
    signedInPages
      .filter((candidate) => candidate.opener !== undefined)
      .map((candidate) => [candidate.id, candidate] as const),
  )('%s points at its opener on a phone', async (_id, candidate) => {
    screen(390)
    const { wrapper } = await openAt(String(candidate.url))
    await vi.waitFor(() => expect(present(candidate.opener)).toBe(true))
    wrapper.unmount()
  })

  it('points a visitor without a session at Sign in, and passes that step with one', async () => {
    screen(1280)
    const { wrapper } = await openAt('/credentials/new', false)
    expect(present(step('token-sign-in').target)).toBe(true)
    const context = { language: 'en', url: new URL('https://console.example') }
    const guard = (status: SessionStatus) => {
      const signIn: TourStep = whatsNewTour(() => status).steps[0]!
      return signIn.skipIf!(context)
    }
    expect(guard('signed-out')).toBe(false)
    expect(guard('checking')).toBe(true)
    expect(guard('signed-in')).toBe(true)
    wrapper.unmount()
  })

  it('points at the reveal dialog once a token was created', async () => {
    screen(1280)
    const { wrapper } = await openAt('/credentials/new')
    await wrapper.get('[data-tour="token-name"] input').setValue('Tour test')
    await wrapper.get('form').trigger('submit')
    await settle()
    expect(present(step('token-reveal').target)).toBe(true)
    wrapper.unmount()
  })

  it('hands back to discovery at the steps the spec names', () => {
    const handoffs = steps
      .filter((candidate) => candidate.next || candidate.previous)
      .map((candidate) => [
        candidate.id,
        (candidate.next ?? candidate.previous)!.app,
        (candidate.next ?? candidate.previous)!.step,
      ])
    expect(handoffs).toEqual([
      ['token-sign-in', 'discovery', 'get-data-token'],
      ['console-to-datasets', 'discovery', 'search-transport'],
    ])
  })
})
