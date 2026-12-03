import {
  expect,
  type Browser,
  type Page,
  type PlaywrightTestArgs,
  type PlaywrightWorkerArgs,
  type TestType,
} from '@playwright/test'
import { pick, picked } from './select.ts'

/** Personas of the local realm have the password of their username. */
export async function signInAtKeycloak(page: Page, persona: string) {
  await page.getByLabel('Username or email').fill(persona)
  await page.getByLabel('Password', { exact: true }).fill(persona)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

/** A page that needs a session shows its prompt; the person asks for the sign-in, and the window leaves then. */
export async function askToSignIn(page: Page) {
  await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/auth\.localhost:8800\/auth\/realms\/noi/)
}

export async function signInAs(page: Page, persona: string, path = '/') {
  await page.goto(path)
  await askToSignIn(page)
  await signInAtKeycloak(page, persona)
}

const preferencesSaved = (page: Page) =>
  page.waitForResponse(
    (response) =>
      response.url().endsWith('/v1/me/preferences') &&
      response.request().method() === 'PUT',
  )

/**
 * Sets the language IAM holds for a persona through the settings page, and returns the one it
 * had, for `setLanguage` to put back. Personas are shared with other runs, so a spec that reads
 * texts names the language it expects instead of assuming it.
 */
export async function setLanguage(
  browser: Browser,
  persona: string,
  locale: string,
): Promise<string> {
  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    await signInAs(page, persona, '/profile')
    const main = page.getByRole('main')
    // The labels are in the language being changed, so the page is recognised by the username.
    await expect
      .poll(() =>
        main
          .locator('input')
          .evaluateAll(
            (inputs, name) =>
              inputs.some(
                (input) => (input as HTMLInputElement).value === name,
              ),
            persona,
          ),
      )
      .toBe(true)
    const select = main.getByRole('combobox', { disabled: false })
    const previous = await picked(select)
    if (previous !== locale) {
      const saved = preferencesSaved(page)
      await pick(select, locale)
      expect((await saved).ok()).toBe(true)
    }
    return previous
  } finally {
    await context.close()
  }
}

/** Sets the language of the personas for a describe block and puts each back afterwards. */
export function withLanguages(
  test: TestType<PlaywrightTestArgs, PlaywrightWorkerArgs>,
  personas: string[],
  locale = 'en',
) {
  const previous = new Map<string, string>()
  test.beforeAll(async ({ browser }) => {
    test.setTimeout(180_000)
    for (const persona of personas) {
      previous.set(persona, await setLanguage(browser, persona, locale))
    }
  })
  test.afterAll(async ({ browser }) => {
    test.setTimeout(180_000)
    for (const [persona, before] of previous) {
      await setLanguage(browser, persona, before)
    }
  })
}

export const iamUrl = process.env.IAM_URL ?? 'http://account.localhost:8800'

/**
 * Resolves with the bearer the app sends to IAM, so a spec can read and write the person's
 * user data as the app does. Call it before the page navigates.
 */
export function captureBearer(page: Page): Promise<string> {
  return new Promise((resolve) => {
    page.on('request', (request) => {
      const bearer = request.headers().authorization
      if (request.url().startsWith(iamUrl) && bearer) resolve(bearer)
    })
  })
}

const dashboardUrl = `${iamUrl}/v1/me/data/console.dashboard`

/** What IAM holds for the person under `console.dashboard`, with its version, or null. */
export async function storedDashboard(page: Page, bearer: string) {
  const response = await page.request.get(dashboardUrl, {
    headers: { Authorization: bearer },
  })
  if (response.status() === 404) return null
  expect(response.ok()).toBe(true)
  return {
    doc: (await response.json()) as {
      widgets: {
        id: string
        type: string
        options: Record<string, unknown>
        pinned?: Record<string, unknown>
      }[]
      custom: string[]
    },
    version: response.headers().etag,
  }
}

/** Replaces what IAM holds for the person; the app reads it again on the next load. */
export async function putDashboard(
  page: Page,
  bearer: string,
  widgets: unknown[] = [],
) {
  const response = await page.request.put(dashboardUrl, {
    headers: { Authorization: bearer },
    data: {
      schema: 1,
      updatedAt: new Date().toISOString(),
      custom: [],
      widgets,
    },
  })
  expect(response.ok()).toBe(true)
}

export async function forgetDashboard(page: Page, bearer: string) {
  await page.request.delete(dashboardUrl, {
    headers: { Authorization: bearer },
  })
}

/** Deletes the persona's dashboard so the next sign-in sees the standard one. */
export async function resetDashboard(browser: Browser, persona: string) {
  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    const bearer = captureBearer(page)
    await signInAs(page, persona)
    await forgetDashboard(page, await bearer)
  } finally {
    await context.close()
  }
}

/** Saves a screenshot when `SHOTS_DIR` is set, for the pages the journey is compared against. */
export async function shot(page: Page, name: string, fullPage = true) {
  const dir = process.env.SHOTS_DIR
  if (!dir) return
  // The grid animates into place for a moment.
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage })
}

/** The addresses the page itself is loaded from: no hidden frame, and not the router changing the address. */
export function pageLoads(page: Page): string[] {
  const urls: string[] = []
  page.on('request', (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      urls.push(request.url())
    }
  })
  return urls
}
