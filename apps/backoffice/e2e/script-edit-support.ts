import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { catalogApi } from './support.ts'

/**
 * Scripts cannot be deleted through the engine API, so the specs of the script editor all work on
 * this one script: created by the first run that finds it missing, extended by every run after.
 * No flow runs it and the specs never activate a revision (the engine cannot deactivate one), so
 * the stack is left as found apart from these stored, unused revisions.
 */
export const scratchScript = 'e2e.backoffice-script-edit'

export const editPath = `/catalog/pipelines/scripts/${scratchScript}/edit`

/** The bearer the app sends to the engine, read from its own requests. */
export function trackBearer(page: Page) {
  let bearer = ''
  page.on('request', (request) => {
    const header = request.headers().authorization
    if (header && request.url().startsWith(catalogApi)) bearer = header
  })
  return async () => {
    await expect.poll(() => bearer, { timeout: 30_000 }).not.toBe('')
    return bearer
  }
}

export async function scriptPointers(
  request: APIRequestContext,
  authorization: string,
) {
  const response = await request.get(
    `${catalogApi}/orchestrator/scripts/${scratchScript}`,
    { headers: { Authorization: authorization } },
  )
  if (response.status() === 404) return undefined
  expect(response.status()).toBe(200)
  const { script } = await response.json()
  return script as { latestRevision: number; activeRevision?: number }
}

/** A valid script that differs from every earlier one. */
export function sourceStamped(tag: string) {
  return `"""Scratch script of the browser specs."""
from opendatahub_flow import step


@step
def main(ctx):
    ctx.log.info("${tag} ${Date.now()}")
    ctx.outputs.set("note", "ok")
`
}

export async function replaceSource(page: Page, text: string) {
  await page.getByRole('textbox', { name: /Python source of/ }).click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(text)
}

export async function storeRevision(page: Page, message: string) {
  await page.getByLabel('What changed').fill(message)
  await page.getByRole('button', { name: 'Store revision' }).click()
  const notice = page.locator('[data-test="notice"]')
  await expect(notice).toContainText(/Stored revision \d+\./)
  return Number(/revision (\d+)/.exec((await notice.textContent()) ?? '')![1])
}
