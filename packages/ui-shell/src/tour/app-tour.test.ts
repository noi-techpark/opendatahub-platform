import { defineTour } from 'opendatahub-vue-design'
import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { appUrls, harness, helpEmail, iamUrl } from '../../test/support.ts'
import AppShell from '../shell/AppShell.vue'
import { whatsNewCrossingProblems } from '../testing.ts'
import HeaderActions from '../shell/HeaderActions.vue'
import TourPrompt from './TourPrompt.vue'
import { appTourPlugin, tourStepTexts, type TourEntry } from './app-tour.ts'

const databrowserUrl = 'https://databrowser.example'

const tour = defineTour({
  id: 'whats-new',
  parts: 14,
  steps: [{ id: 'intro', part: 1, url: '/', ...tourStepTexts('intro') }],
})

const startHere: TourEntry = {
  tour: 'whats-new',
  app: 'discovery',
  step: 'intro',
  url: '/',
}

const mounted: { unmount(): void }[] = []

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  window.history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
  localStorage.clear()
  sessionStorage.clear()
})

function shell(
  app: 'discovery' | 'console',
  tours: boolean,
  options: { languages?: string[]; notices?: boolean } = {},
) {
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: query.includes('min-width'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
  const context = harness({ languages: options.languages })
  const plugin = appTourPlugin({
    app,
    config: { appUrls, databrowserUrl, ...(tours ? { tours: true } : {}) },
    router: context.router,
    locale: context.controller,
    tours: [tour],
    entry: startHere,
  })
  const wrapper = context.mountShell(
    AppShell,
    {
      appName: app,
      config: { badge: null, iamUrl, appUrls, helpEmail, ssoTimeoutMs: 4_000 },
    },
    {
      default: () => 'Page',
      ...(options.notices ? { notices: () => h(TourPrompt) } : {}),
    },
    [plugin],
  )
  mounted.push(wrapper)
  return { wrapper, context }
}

describe('the tour switch', () => {
  it('leaves out the entry, the prompt and the layer while the environment has no tours', async () => {
    const { wrapper } = shell('discovery', false, { notices: true })
    await flushPromises()
    expect(wrapper.find('[data-test="tour-entry"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="tour-prompt"]').exists()).toBe(false)
    expect(document.querySelector('[data-tour-layer]')).toBeNull()
  })
})

describe("What's new", () => {
  it('starts the tour in the app where it starts, at its first step', async () => {
    const { wrapper, context } = shell('discovery', true)
    await flushPromises()
    const entry = wrapper.get('header [data-test="tour-entry"]')
    expect(entry.element.tagName).toBe('BUTTON')
    expect(entry.text()).toBe("What's new")
    await entry.trigger('click')
    await flushPromises()
    expect(context.router.currentRoute.value.query).toMatchObject({
      tour: 'whats-new',
      step: 'intro',
    })
    expect(document.querySelector('[data-tour-frame]')?.textContent).toContain(
      'A short tour',
    )
  })

  it('starts from the entry address with only the tour keys, so a search or filters left from before cannot hide its first steps', async () => {
    const { wrapper, context } = shell('discovery', true, { notices: true })
    await context.router.push('/?q=parking&category=mobility&nature=realtime')
    await flushPromises()
    await wrapper.get('header [data-test="tour-entry"]').trigger('click')
    await flushPromises()
    expect(context.router.currentRoute.value.path).toBe('/')
    expect(context.router.currentRoute.value.query).toEqual({
      tour: 'whats-new',
      step: 'intro',
    })
  })

  it('starts from the entry address from the first-visit prompt too', async () => {
    const { wrapper, context } = shell('discovery', true, { notices: true })
    await context.router.push('/?q=parking&category=mobility')
    await flushPromises()
    await wrapper.get('[data-test="tour-prompt"] button').trigger('click')
    await flushPromises()
    expect(context.router.currentRoute.value.query).toMatchObject({
      tour: 'whats-new',
      step: 'intro',
    })
    expect(context.router.currentRoute.value.query).not.toHaveProperty('q')
    expect(context.router.currentRoute.value.query).not.toHaveProperty(
      'category',
    )
  })

  it('leaves the address alone when a tour resumes from it', async () => {
    const resumed = '/?q=parking&category=mobility&tour=whats-new&step=intro'
    window.history.replaceState(null, '', resumed)
    const { context } = shell('discovery', true)
    await context.router.push(resumed)
    await flushPromises()
    document.querySelector<HTMLButtonElement>('[data-tour-continue]')!.click()
    await flushPromises()
    expect(document.querySelector('[data-tour-frame]')).not.toBeNull()
    expect(context.router.currentRoute.value.query).toMatchObject({
      q: 'parking',
      category: 'mobility',
      tour: 'whats-new',
      step: 'intro',
    })
  })

  it("drops the handoff stamp of an arrival from the router's route, though the router's first navigation goes to the address that carries it", async () => {
    const arrived = `/?tour=whats-new&step=intro&th=${Math.floor(Date.now() / 1000)}`
    window.history.replaceState(null, '', arrived)
    const { context } = shell('discovery', true)
    await context.router.push(arrived)
    await flushPromises()
    expect(document.querySelector('[data-tour-confirm]')).toBeNull()
    expect(document.querySelector('[data-tour-frame]')).not.toBeNull()
    // The harness router keeps its own history, so its route is the address here.
    expect(context.router.currentRoute.value.query).toEqual({
      tour: 'whats-new',
      step: 'intro',
    })
  })

  it('links to the app where the tour starts, with the tour, its step and a handoff stamp, so it continues without asking', async () => {
    const { wrapper } = shell('console', true, { languages: ['de'] })
    await flushPromises()
    const entry = wrapper.get('header [data-test="tour-entry"]')
    expect(entry.text()).toBe('Neuigkeiten')
    const href = new URL(entry.attributes('href')!)
    expect(href.origin).toBe(appUrls.discovery)
    expect(href.pathname).toBe('/')
    expect(Object.fromEntries(href.searchParams)).toEqual({
      tour: 'whats-new',
      step: 'intro',
      th: expect.any(String),
    })
  })
})

describe("What's new in a phone menu", () => {
  it('closes the menu it sits in when pressed, so the tour is not shown inside it', async () => {
    const context = harness()
    const close = vi.fn()
    const plugin = appTourPlugin({
      app: 'discovery',
      config: { appUrls, databrowserUrl, tours: true },
      router: context.router,
      locale: context.controller,
      tours: [tour],
      entry: startHere,
    })
    const wrapper = context.mountShell(
      HeaderActions,
      { placement: 'menu', signedIn: false, close },
      {},
      [plugin],
    )
    mounted.push(wrapper)
    await wrapper.get('[data-test="tour-entry"]').trigger('click')
    await flushPromises()
    expect(close).toHaveBeenCalledOnce()
  })
})

describe('the first-visit prompt', () => {
  it('offers the tour until the person says Not now, and remembers it', async () => {
    const first = shell('discovery', true, { notices: true })
    await flushPromises()
    const prompt = first.wrapper.get('[data-test="tour-prompt"]')
    expect(prompt.attributes('aria-labelledby')).toBeTruthy()
    expect(prompt.text()).toContain(
      "New here? Take a short tour of what's new.",
    )
    expect(
      prompt
        .findAll('button')
        .map((b) => b.text() || b.attributes('aria-label')),
    ).toEqual(['Start the tour', 'Not now'])
    await prompt.get('button[aria-label="Not now"]').trigger('click')
    expect(first.wrapper.find('[data-test="tour-prompt"]').exists()).toBe(false)
    first.wrapper.unmount()
    mounted.splice(mounted.indexOf(first.wrapper), 1)

    const again = shell('discovery', true, { notices: true })
    await flushPromises()
    expect(again.wrapper.find('[data-test="tour-prompt"]').exists()).toBe(false)
  })
})

describe('the crossings between discovery and the console', () => {
  it('name a step missing, at another address, or linked wrongly', () => {
    const broken = defineTour({
      id: 'whats-new',
      steps: [
        { id: 'get-data-token', url: '/elsewhere', ...tourStepTexts('intro') },
        {
          id: 'other',
          url: '/',
          ...tourStepTexts('intro'),
          next: { app: 'console', step: 'token-name', url: '/credentials/new' },
        },
      ],
    })
    expect(whatsNewCrossingProblems(broken, 'discovery')).toEqual([
      'discovery has get-data-token at /elsewhere, not /datasets/sta-public-transport.gtfs-static/get-data',
      'discovery has no step gtfs-open-databrowser',
      'other links to console token-name at /credentials/new, which is no crossing',
    ])
  })
})

describe('the texts of a step', () => {
  it('carry the action of an action step and the hint of an info step, in the tour language', () => {
    const action = tourStepTexts('home-format')
    expect(typeof action.action === 'function' && action.action('de')).toBe(
      'Kreuzen Sie „GTFS“ an.',
    )
    expect(action).not.toHaveProperty('nextHint')
    const info = tourStepTexts('intro')
    expect(typeof info.nextHint === 'function' && info.nextHint('en')).toBe(
      'filter the catalog by format',
    )
    expect(info).not.toHaveProperty('action')
  })
})
