import { expect, test } from '@playwright/test'
import {
  editPath,
  replaceSource,
  scratchScript,
  scriptPointers,
  sourceStamped,
  storeRevision,
  trackBearer,
} from './script-edit-support.ts'
import { catalogApi, openAs, writer } from './support.ts'

test.describe.configure({ mode: 'serial' })

test.describe('the script editor', () => {
  test('creates the scratch script when an earlier run has not', async ({
    page,
    request,
  }) => {
    const bearer = trackBearer(page)
    await openAs(page, writer, '/catalog/pipelines/scripts')
    const existing = await scriptPointers(request, await bearer())
    test.skip(existing !== undefined, 'the scratch script exists already')

    await page.goto('/catalog/pipelines/scripts/new')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'New script',
    )
    await page.getByLabel('Name').fill(scratchScript)
    await page.getByLabel('What changed').fill('First version')
    await page.getByRole('button', { name: 'Store revision' }).click()
    await expect(page).toHaveURL(new RegExp(`${scratchScript}/edit$`))
    await expect(page.locator('[data-test="base"]')).toHaveText(
      'From revision 1',
    )
    await page.getByRole('link', { name: 'View script' }).click()
    await expect(page).toHaveURL(
      new RegExp(`/catalog/pipelines/scripts/${scratchScript}$`),
    )
  })

  test('marks a compile problem, stores a fixed revision and asks before activating it', async ({
    page,
  }) => {
    await openAs(page, writer, editPath)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      `Edit ${scratchScript}`,
    )
    await expect(page.locator('[data-test="base"]')).toContainText(
      'From revision',
    )

    await replaceSource(page, 'def main(ctx)\n    pass\n')
    await expect(page.locator('[data-test="dirty"]')).toBeVisible()
    await page.getByLabel('What changed').fill('Broken on purpose')
    await page.getByRole('button', { name: 'Store revision' }).click()

    const failure = page.locator('[data-test="failure"]')
    await expect(failure).toContainText('The script was not stored')
    await expect(failure).toContainText(/Line 1, column \d+: /)
    await expect(page.locator('.cm-lint-marker-error')).toBeVisible()

    await failure.getByRole('button', { name: /Line 1/ }).click()
    await expect(page.locator('.cm-content')).toBeFocused()

    await replaceSource(page, sourceStamped('fixed'))
    const stored = await storeRevision(page, 'Log a stamped line')
    await expect(page.locator('[data-test="base"]')).toHaveText(
      `From revision ${stored}`,
    )

    await page
      .getByRole('button', { name: `Activate revision ${stored}…` })
      .click()
    const dialog = page.getByRole('dialog')
    await expect(
      dialog.getByRole('heading', {
        name: `Activate revision ${stored} of ${scratchScript}?`,
      }),
    ).toBeVisible()
    await expect(
      dialog.locator('[data-test="activation-effect"]'),
    ).toContainText(`use revision ${stored}`)
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toHaveCount(0)

    await page.getByRole('tab', { name: 'Revisions' }).click()
    await expect(
      page.locator('tr', { hasText: 'Log a stamped line' }).first(),
    ).toBeVisible()
  })

  test('offers to reload and reapply when someone saved in between', async ({
    page,
    request,
  }) => {
    const bearer = trackBearer(page)
    await openAs(page, writer, editPath)
    await expect(page.locator('[data-test="base"]')).toContainText(
      'From revision',
    )
    const before = (await scriptPointers(request, await bearer()))!
    const source = (
      await (
        await request.get(
          `${catalogApi}/orchestrator/scripts/${scratchScript}/revisions/${before.latestRevision}`,
          {
            headers: { Authorization: await bearer() },
          },
        )
      ).json()
    ).content as string

    const competing = await request.post(
      `${catalogApi}/orchestrator/scripts/${scratchScript}/revisions`,
      {
        headers: { Authorization: await bearer() },
        data: {
          language: 'python',
          content: `${source}# another hand ${Date.now()}\n`,
          message: 'Someone edits the end',
          baseRevision: before.latestRevision,
          activate: false,
        },
      },
    )
    expect(competing.status()).toBe(201)
    const competingRevision = before.latestRevision + 1

    await replaceSource(page, `# my note ${Date.now()}\n${source}`)
    await page.getByLabel('What changed').fill('My note')
    await page.getByRole('button', { name: 'Store revision' }).click()
    const banner = page.locator('[data-test="stale"]')
    await expect(banner).toContainText(
      `Revision ${competingRevision} was stored by`,
    )

    await banner
      .getByRole('button', { name: 'Reload and reapply my edits' })
      .click()
    await expect(page.locator('[data-test="notice"]')).toContainText(
      `reapplied on revision ${competingRevision}`,
    )
    await expect(page.locator('[data-test="base"]')).toHaveText(
      `From revision ${competingRevision}`,
    )
    await page.getByRole('button', { name: 'Show changes' }).click()
    await expect(page.locator('#changes .cm-merge-b')).toBeVisible()
  })

  test('compares revisions side by side and on one column when narrow', async ({
    page,
  }) => {
    await openAs(page, writer, editPath)
    await page.getByRole('tab', { name: 'Revisions' }).click()
    await page
      .getByRole('button', { name: /^Compare revision \d+ with/ })
      .first()
      .click()
    const pane = page.locator('[data-test="diff-pane"]')
    await expect(pane).toHaveAttribute('data-layout', 'side')
    await expect(pane.locator('.cm-editor')).toHaveCount(2)
    await expect(pane.locator('.cm-changedLine').first()).toBeVisible()

    await page.setViewportSize({ width: 600, height: 900 })
    await expect(pane).toHaveAttribute('data-layout', 'unified')
    await expect(pane.locator('.cm-editor')).toHaveCount(1)
  })

  test('is usable from the keyboard and completes the SDK', async ({
    page,
  }) => {
    await openAs(page, writer, editPath)
    const editor = page.getByRole('textbox', { name: /Python source of/ })
    await editor.click()
    await page.keyboard.press('Control+End')
    await page.keyboard.type('\nctx.lo')
    const options = page.locator('.cm-tooltip-autocomplete li')
    await expect(options.first()).toContainText('log')
    await page.keyboard.press('Escape')

    await page.keyboard.press('Control+F')
    await expect(page.getByRole('textbox', { name: 'Find' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(editor).toBeFocused()

    await page.keyboard.press('Escape')
    await page.keyboard.press('Tab')
    await expect(editor).not.toBeFocused()
    await expect(page.getByLabel('What changed')).toBeFocused()
  })

  test('keeps an unsaved edit as a draft when the page is left and opened again', async ({
    page,
  }) => {
    page.on('dialog', (dialog) => void dialog.accept())
    await openAs(page, writer, editPath)
    const draft = sourceStamped('draft')
    await replaceSource(page, draft)
    await expect(page.locator('[data-test="dirty"]')).toBeVisible()

    await page.getByRole('link', { name: 'View script' }).click()
    await expect(page).toHaveURL(
      new RegExp(`/catalog/pipelines/scripts/${scratchScript}$`),
    )
    await page.goBack()
    await expect(page.locator('[data-test="dirty"]')).toBeVisible()
    await expect(page.locator('.cm-content')).toContainText(
      'ctx.log.info("draft',
    )

    await page.getByRole('button', { name: 'Discard changes' }).click()
    await expect(page.locator('[data-test="dirty"]')).toHaveCount(0)
  })

  test('shows a viewer the source and nothing to change', async ({ page }) => {
    await openAs(page, 'pipeline-viewer', editPath)
    await expect(page.locator('[data-test="read-only"]')).toContainText(
      'pipeline-author',
    )
    await expect(
      page.getByRole('textbox', { name: /Python source of/ }),
    ).toHaveAttribute('aria-readonly', 'true')
    await expect(
      page.getByRole('button', { name: 'Store revision' }),
    ).toHaveCount(0)
    await page.getByRole('tab', { name: 'Revisions' }).click()
    await expect(page.getByRole('button', { name: /Activate/ })).toHaveCount(0)
    await expect(
      page.getByRole('button', { name: /^Compare revision \d+ with/ }).first(),
    ).toBeVisible()
  })

  test('shows an operator who opens the new script page no-access, at the same URL', async ({
    page,
  }) => {
    await openAs(page, 'pipeline-operator', '/catalog/pipelines/scripts/new')
    await expect(page).toHaveURL(/\/catalog\/pipelines\/scripts\/new$/)
    await expect(page.getByText('It needs pipeline-author')).toBeVisible()
  })
})
