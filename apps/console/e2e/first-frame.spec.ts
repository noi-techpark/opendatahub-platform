import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import {
  askToSignIn,
  pageLoads,
  setLanguage,
  signInAs,
  signInAtKeycloak,
  withLanguages,
} from './support.ts'

const apps = {
  console: process.env.CONSOLE_URL ?? 'http://console.localhost:8800',
  backoffice: process.env.BACKOFFICE_URL ?? 'http://backoffice.localhost:8800',
  discovery: process.env.DISCOVERY_URL ?? 'http://discovery.localhost:8800',
}
const authUrl = process.env.AUTH_URL ?? 'http://auth.localhost:8800'
type App = keyof typeof apps

// The request of the hidden frame that asks Keycloak; the apps' own requests do not match it.
const keycloakAsked = /\/protocol\/openid-connect\/auth\?/

/** The runtime configuration's default for how long the apps wait for Keycloak's answer. */
const keycloakAnswerMs = Number(process.env.SSO_TIMEOUT_MS ?? 4_000)
/** How long a test waits for a notice that appears once that wait has run out. */
const unreachableNoticeMs = keycloakAnswerMs + 10_000

interface Seen {
  lang: string | null
  /** The accessible label of the account corner's badge, null while the header offers Log in. */
  label: string | null
  /** Whether the account corner's badge is drawn; false means the header offers Log in. */
  badge: boolean
  /** Where the badge is drawn, null when there is none. */
  box: string | null
}

interface Report {
  frames: Seen[]
}

// Runs in every page of the tab. A frame counts from the first one that has content, so what the
// person sees first is what is recorded, and only a change is written down.
const probe = () => {
  if (window !== window.top) return
  const report = (window as unknown as { __report?: (entry: Seen) => void })
    .__report
  let last = ''
  const frame = () => {
    const app = document.getElementById('app')
    if (app && app.childElementCount > 0) {
      const lang = document.documentElement.getAttribute('lang')
      const button = document.querySelector('button[aria-haspopup="menu"]')
      const label =
        button?.querySelector('span.sr-only')?.textContent?.trim() ?? null
      const rect = button?.getBoundingClientRect()
      const box = rect
        ? [rect.x, rect.y, rect.width, rect.height]
            .map((value) => value.toFixed(1))
            .join(' ')
        : null
      const key = `${lang}|${label}|${box}`
      if (key !== last) {
        last = key
        report?.({ lang, label, badge: button !== null, box })
      }
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}

async function watch(page: Page): Promise<Report> {
  const report: Report = { frames: [] }
  await page.exposeFunction('__report', (seen: Seen) => {
    report.frames.push(seen)
  })
  await page.addInitScript(probe)
  return report
}

/** The badge of the account corner is where it will stay from the first frame it is drawn in. */
const boxes = (report: Report) =>
  new Set(report.frames.map((seen) => seen.box).filter((box) => box !== null))

async function signInAtDiscovery(page: Page, persona: string) {
  await page.goto(apps.discovery)
  await page.getByRole('button', { name: 'Log in' }).click()
  await signInAtKeycloak(page, persona)
  // The language cookie is written when IAM's answer is adopted, which is when the name is drawn.
  await expect(
    page.getByRole('button', { name: /^(Account|Konto): \S/ }),
  ).toBeVisible()
}

// Any app of the domain will do as the first; discovery starts from the console, the others from discovery.
async function signInElsewhere(page: Page, target: App, persona: string) {
  if (target === 'discovery') {
    await signInAs(page, persona)
    await expect(
      page.getByRole('button', { name: /^(Account|Konto): \S/ }),
    ).toBeVisible()
  } else {
    await signInAtDiscovery(page, persona)
  }
}

/**
 * What another app of the domain would have left: the two cookies on the shared domain. Locally the
 * browser refuses a cookie for `localhost`, so each app's cookies are its own and the test writes
 * them to the origin it opens.
 */
async function leaveSharedCookies(
  context: BrowserContext,
  origin: string,
  cookies: Array<{ name: string; value: string }>,
) {
  await context.addCookies(
    cookies.map(({ name, value }) => ({
      name,
      value,
      url: new URL(origin).origin,
    })),
  )
}

const sharedCookieNames = ['opendatahub-session', 'opendatahub-language']

const sharedCookiesOf = async (context: BrowserContext, origin: string) =>
  (await context.cookies(origin)).filter((cookie) =>
    sharedCookieNames.includes(cookie.name),
  )

/** IAM's answer about the person is the last thing that can change the first frame; a frame later it is drawn. */
const iamAnswer = (page: Page) =>
  page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/v1/me',
  )

async function settled(
  page: Page,
  answer: Promise<unknown> = Promise.resolve(),
) {
  await answer
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  )
}

/** Keycloak's frame request is held until `release`, and `asked` says it is there. */
async function holdKeycloak(page: Page) {
  let release!: () => void
  let asked!: () => void
  const gate = new Promise<void>((resolve) => (release = resolve))
  const requested = new Promise<void>((resolve) => (asked = resolve))
  await page.route(keycloakAsked, async (route) => {
    asked()
    await gate
    await route.continue()
  })
  return { release, requested }
}

test.use({ locale: 'en-US' })

test.describe('arriving signed in, with the language of an `it` person in an `en` browser', () => {
  withLanguages(test, ['editor'], 'it')

  for (const target of Object.keys(apps) as App[]) {
    test(`${target} on reload draws the person's name and language in its first frame, loads once and never changes`, async ({
      page,
    }) => {
      await signInElsewhere(page, target, 'editor')
      await page.goto(apps[target])
      await expect(
        page.getByRole('button', { name: /Account: Edda Editor/ }),
      ).toBeVisible()
      const report = await watch(page)
      const loads = pageLoads(page)
      const address = page.url()
      const answer = iamAnswer(page)
      await page.reload()
      await settled(page, answer)
      expect(loads).toEqual([address])
      expect(report.frames).toEqual([
        {
          lang: 'it',
          label: 'Account: Edda Editor',
          badge: true,
          box: expect.any(String),
        },
      ])
    })

    test(`${target} on a first visit of a person another app of the domain left its cookies for is in their language from the first frame, with no Log in and no shift`, async ({
      page,
      context,
    }) => {
      await signInElsewhere(page, target, 'editor')
      // Another app of the domain wrote these on the shared domain; here they go to the origin.
      const signedInAt = target === 'discovery' ? apps.console : apps.discovery
      const left = await sharedCookiesOf(context, signedInAt)
      await context.clearCookies({ name: 'opendatahub-session' })
      await context.clearCookies({ name: 'opendatahub-language' })
      await page.evaluate(() => localStorage.clear())
      const other = await context.newPage()
      await leaveSharedCookies(context, apps[target], left)
      const report = await watch(other)
      const loads = pageLoads(other)
      const answer = iamAnswer(other)
      await other.goto(apps[target])
      await settled(other, answer)
      expect(loads).toEqual([new URL('/', apps[target]).href])
      const first = report.frames[0]!
      expect(first.lang).toBe('it')
      expect(first.label).not.toBeNull()
      expect(new Set(report.frames.map((seen) => seen.lang))).toEqual(
        new Set(['it']),
      )
      expect(report.frames.every((seen) => seen.badge)).toBe(true)
      expect(boxes(report).size).toBe(1)
      expect(report.frames.at(-1)!.label).toBe('Account: Edda Editor')
    })

    test(`${target} on a first visit with no cookie of the domain, as locally, loads once, shows Log in and then the person`, async ({
      page,
    }) => {
      await signInElsewhere(page, target, 'editor')
      const report = await watch(page)
      const loads = pageLoads(page)
      const answer = iamAnswer(page)
      await page.goto(apps[target])
      await settled(page, answer)
      expect(loads).toHaveLength(1)
      expect(report.frames.at(-1)).toMatchObject({
        lang: 'it',
        label: 'Account: Edda Editor',
        badge: true,
      })
    })
  }
})

test.describe('a signed-out visitor', () => {
  for (const [app, path, heading] of [
    ['console', '/profile', 'Sign in to continue'],
    ['backoffice', '/catalog', 'Sign in to continue'],
    ['discovery', '/', 'Collections'],
  ] as const) {
    test(`of the ${app} sees its final content while Keycloak has not answered, and the load event does not wait for it`, async ({
      page,
    }) => {
      const kept = await holdKeycloak(page)
      const loads = pageLoads(page)
      await page.goto(`${apps[app]}${path}`)
      await expect(
        page.getByRole('heading', { level: 1, name: heading }),
      ).toBeVisible()
      await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible()
      // The frame is asked after the page has loaded and its request is still unanswered.
      await kept.requested
      await expect(
        page.getByRole('heading', { level: 1, name: heading }),
      ).toBeVisible()
      expect(
        await page.evaluate(
          () =>
            (
              performance.getEntriesByType(
                'navigation',
              )[0] as PerformanceNavigationTiming
            ).loadEventEnd,
        ),
      ).toBeGreaterThan(0)
      expect(loads).toEqual([`${apps[app]}${path}`])
      kept.release()
    })
  }

  test('of a page of the console that needs a session is not sent to Keycloak until they click Sign in', async ({
    page,
  }) => {
    const loads = pageLoads(page)
    await page.goto(`${apps.console}/profile`)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Sign in to continue' }),
    ).toBeVisible()
    await settled(page)
    expect(loads).toEqual([`${apps.console}/profile`])
    await askToSignIn(page)
  })
})

test.describe('a hint whose Keycloak session is gone', () => {
  test('draws the signed-in corner at once, then Log in and the sign-in prompt, and drops the hint', async ({
    page,
    context,
  }) => {
    await signInAs(page, 'editor')
    await expect(page.getByRole('button', { name: /^Account:/ })).toBeVisible()
    await context.clearCookies({ domain: new URL(authUrl).hostname })
    const report = await watch(page)
    const loads = pageLoads(page)
    await page.reload()
    await expect(
      page.getByRole('heading', { level: 1, name: 'Sign in to continue' }),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible()
    await settled(page)
    expect(loads).toHaveLength(1)
    expect(report.frames[0]!.badge).toBe(true)
    expect(report.frames[0]!.label).toMatch(/^Account:/)
    expect(report.frames.at(-1)!.badge).toBe(false)
    expect(await sharedCookiesOf(context, apps.console)).toEqual([])
  })
})

test.describe('signing out', () => {
  test('clears the two cookies and the name this origin remembered', async ({
    page,
    context,
  }) => {
    await signInAs(page, 'editor')
    await expect(
      page.getByRole('button', { name: /Account: Edda Editor/ }),
    ).toBeVisible()
    expect(
      (await sharedCookiesOf(context, apps.console)).map((c) => c.name),
    ).toEqual(expect.arrayContaining(sharedCookieNames))
    await page.getByRole('button', { name: /Account: Edda Editor/ }).click()
    await page.getByRole('menuitem', { name: 'Sign out' }).click()
    await expect(
      page.getByRole('heading', { level: 1, name: 'Sign in to continue' }),
    ).toBeVisible()
    expect(await sharedCookiesOf(context, apps.console)).toEqual([])
    expect(
      await page.evaluate(() =>
        localStorage.getItem('opendatahub.identity.name'),
      ),
    ).toBeNull()
  })

  test('while the hint is still being checked still signs out, and Keycloak’s session ends', async ({
    page,
    context,
  }) => {
    await signInAs(page, 'editor')
    await expect(
      page.getByRole('button', { name: /Account: Edda Editor/ }),
    ).toBeVisible()
    const kept = await holdKeycloak(page)
    // With a hint the frame is asked at once and holds the load event, so the page is not waited for to finish.
    await page.reload({ waitUntil: 'commit' })
    await expect(
      page.getByRole('button', { name: /Account: Edda Editor/ }),
    ).toBeVisible()
    await kept.requested
    await page.getByRole('button', { name: /Account: Edda Editor/ }).click()
    await page.getByRole('menuitem', { name: 'Sign out' }).click()
    kept.release()
    await expect(
      page.getByRole('heading', { level: 1, name: 'Sign in to continue' }),
    ).toBeVisible()
    await expect
      .poll(async () =>
        (await context.cookies(authUrl)).some(
          (cookie) => cookie.name === 'KEYCLOAK_SESSION' && cookie.value !== '',
        ),
      )
      .toBe(false)
  })
})

test.describe('another person on the same browser', () => {
  const previous = new Map<string, string>()
  test.beforeAll(async ({ browser }) => {
    test.setTimeout(180_000)
    previous.set('editor', await setLanguage(browser, 'editor', 'it'))
    previous.set('user', await setLanguage(browser, 'user', 'de'))
  })
  test.afterAll(async ({ browser }) => {
    test.setTimeout(180_000)
    for (const [persona, before] of previous) {
      await setLanguage(browser, persona, before)
    }
  })

  test('never gets the language or the name of the person before, whose session had lapsed', async ({
    page,
    context,
  }) => {
    await signInAs(page, 'editor')
    await expect(
      page.getByRole('button', { name: /Account: Edda Editor/ }),
    ).toBeVisible()
    await context.clearCookies({ domain: new URL(authUrl).hostname })
    const report = await watch(page)
    await page.reload()
    await expect(
      page.getByRole('heading', { level: 1, name: 'Sign in to continue' }),
    ).toBeVisible()
    const before = report.frames.length

    await page.getByRole('main').getByRole('button').first().click()
    await signInAtKeycloak(page, 'user')
    await expect(page.getByRole('button', { name: /Konto: Una/ })).toBeVisible()
    await settled(page)
    const after = report.frames.slice(before)
    expect(after.length).toBeGreaterThan(0)
    for (const seen of after) {
      expect(seen.label ?? '').not.toContain('Edda')
      expect(seen.lang).not.toBe('it')
    }
    expect(after.at(-1)).toMatchObject({
      lang: 'de',
      label: 'Konto: Una User',
      badge: true,
    })
  })

  test('opening an app that remembers the person before, after they signed out elsewhere and another signed in, shows neither their name nor their language in any frame', async ({
    page,
    context,
  }) => {
    // The first person is known to the console: its name is kept there with their sign-in's nonce.
    await signInAs(page, 'editor')
    await expect(
      page.getByRole('button', { name: /Account: Edda Editor/ }),
    ).toBeVisible()
    const remembered = await page.evaluate(() =>
      localStorage.getItem('opendatahub.identity.name'),
    )
    expect(remembered).toContain('Edda Editor')

    // They sign out at discovery, and another person signs in there.
    await page.goto(apps.discovery)
    await page.getByRole('button', { name: /Account: Edda Editor/ }).click()
    // The person reads Italian here; Sign out is the last item of the menu.
    await page.getByRole('menuitem').last().click()
    await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible()
    await signInAtDiscovery(page, 'user')
    const shared = await sharedCookiesOf(context, apps.discovery)
    expect(shared.map((cookie) => cookie.name).sort()).toEqual(
      [...sharedCookieNames].sort(),
    )

    // The domain's cookies are now the second person's; locally the console origin gets them.
    await context.clearCookies({ name: 'opendatahub-session' })
    await context.clearCookies({ name: 'opendatahub-language' })
    const other = await context.newPage()
    await leaveSharedCookies(context, apps.console, shared)
    const report = await watch(other)
    const answer = iamAnswer(other)
    await other.goto(apps.console)
    await settled(other, answer)
    expect(
      await other.evaluate(() =>
        localStorage.getItem('opendatahub.identity.name'),
      ),
    ).not.toContain('Edda')
    expect(report.frames.length).toBeGreaterThan(0)
    for (const seen of report.frames) {
      expect(seen.label ?? '').not.toContain('Edda')
      expect(seen.lang).toBe('de')
    }
    expect(report.frames.at(-1)!.label).toBe('Konto: Una User')
  })
})

test.describe('Keycloak that does not answer', () => {
  test('leaves the page signed out with a notice, after a bounded wait, and never sends the window away', async ({
    page,
  }) => {
    await page.route(keycloakAsked, (route) => route.abort())
    const loads = pageLoads(page)
    await page.goto(`${apps.console}/profile`)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Sign in to continue' }),
    ).toBeVisible()
    await expect(page.getByText('Sign-in service unreachable')).toBeVisible({
      timeout: unreachableNoticeMs,
    })
    expect(loads).toEqual([`${apps.console}/profile`])
  })

  test('shows discovery with no notice about a sign-in nobody asked for, after the wait has run out', async ({
    page,
  }) => {
    await page.clock.install()
    await page.route(keycloakAsked, (route) => route.abort())
    await page.goto(apps.discovery)
    await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible()
    await page.clock.runFor(keycloakAnswerMs + 1_000)
    await expect(page.getByText('Sign-in service unreachable')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible()
  })
})
