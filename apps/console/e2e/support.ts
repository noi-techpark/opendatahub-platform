import {
  expect,
  type Browser,
  type Page,
  type PlaywrightTestArgs,
  type PlaywrightWorkerArgs,
  type TestType,
} from '@playwright/test'

/** Personas of the local realm have the password of their username. */
export async function signInAtKeycloak(page: Page, persona: string) {
  await page.getByLabel('Username or email').fill(persona)
  await page.getByLabel('Password', { exact: true }).fill(persona)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

export async function signInAs(page: Page, persona: string, path = '/') {
  await page.goto(path)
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
    await expect(main.getByLabel('Username', { exact: true })).toHaveValue(
      persona,
    )
    const select = main.locator('select:not([disabled])')
    const previous = await select.inputValue()
    if (previous !== locale) {
      const saved = preferencesSaved(page)
      await select.selectOption(locale)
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
