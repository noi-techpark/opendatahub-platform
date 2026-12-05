import { expect, test, type Page } from '@playwright/test'
import {
  chooseScript,
  closeDetails,
  editorText,
  ensureScratch,
  flowEdit,
  flowName,
  openDetails,
  openFlowEditor,
  openTestRun,
  restoreActive,
  runIdOf,
  scriptName,
  step,
  target,
  wideViewport,
  type Pointer,
} from './edit-loop-support.ts'
import { openEngine, type Engine } from './flows-support.ts'
import { replaceSource } from './script-edit-support.ts'
import { writer } from './support.ts'
import { enterText } from './select.ts'

// The edit loop of a script on the live engine, on the scratch script and the scratch flow that
// uses it: the flow runs dry with an unsaved draft and then with a stored revision. The revision is
// stored but never activated, and `content` and its scripts are not touched.

// Per run, so the edited source never equals a revision stored by an earlier run.
const logLine = `e2e: harmless log line ${new Date().toISOString()}`

let originalFlow: Pointer | undefined
let originalScript: Pointer
let stored = 0

// A dry test run of the scratch flow with the chosen script; the result is the panel of its first step.
async function runWithScript(page: Page, choice: RegExp) {
  const form = await openTestRun(page)
  await enterText(form.getByLabel('Distribution'), target)
  await chooseScript(form, choice)
  await expect(form.getByRole('checkbox', { name: /^Dry run/ })).toBeChecked()
  await form.getByRole('button', { name: 'Start dry run' }).click()
  await expect(page.getByTestId('test-run-result')).toContainText('Succeeded', {
    timeout: 120_000,
  })
  return openDetails(page, 'first')
}

test.describe.configure({ mode: 'serial' })
test.use({ viewport: wideViewport })

test.beforeAll(async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL })
  try {
    const page = await context.newPage()
    const engine: Engine = await openEngine(
      page,
      writer,
      '/catalog/pipelines/flows',
    )
    await ensureScratch(engine)
    originalScript = await engine.pointers('scripts', scriptName)
    originalFlow = await engine.pointers('flows', flowName)
  } finally {
    await context.close()
  }
})

test.afterAll(async ({ browser, baseURL }) => {
  await restoreActive(browser, baseURL, originalFlow)
})

test.describe('the script editor and the edit loop on the live engine', () => {
  test('runs the scratch flow with the unsaved draft and stores the script', async ({
    page,
  }) => {
    page.on('dialog', (dialog) => void dialog.accept())
    await openEngine(
      page,
      writer,
      `/catalog/pipelines/scripts/${scriptName}/edit`,
    )
    await expect(page.locator('[data-test="base"]')).toContainText(
      'From revision',
    )
    const text = await editorText(page, '[data-test="code-editor"]')
    await replaceSource(
      page,
      `${text.trimEnd()}\n    ctx.log.info("${logLine}")\n`,
    )
    await expect(page.locator('[data-test="dirty"]')).toBeVisible()

    // The draft lives in the app, so the page is left through its router, not by a page load. The
    // scratch flow is inactive, so no page links to it.
    await page.evaluate((path) => {
      history.pushState({}, '', path)
      window.dispatchEvent(new PopStateEvent('popstate'))
    }, flowEdit)
    await expect(page.locator('.vue-flow__node').first()).toBeVisible()

    const draftResult = await runWithScript(page, /^Unsaved draft/)
    await draftResult.getByRole('tab', { name: 'Logs' }).click()
    await expect(draftResult.getByRole('log')).toContainText(logLine)

    await draftResult.getByRole('tab', { name: 'Script', exact: true }).click()
    await draftResult
      .getByRole('link', { name: 'Open the script page' })
      .click()
    await expect(page.locator('[data-test="dirty"]')).toBeVisible()
    expect(await editorText(page, '[data-test="code-editor"]')).toContain(
      logLine,
    )

    await page.getByLabel('What changed').fill('e2e: log a line')
    await page.getByRole('button', { name: 'Store revision' }).click()
    const notice = page.locator('[data-test="notice"]')
    await expect(notice).toContainText(
      /Stored revision \d+\. It is not active yet\./,
    )
    stored = Number(
      /revision (\d+)/.exec((await notice.textContent()) ?? '')![1],
    )
    expect(stored).toBeGreaterThan(originalScript.latest)
  })

  test('runs the scratch flow with the stored, inactive revision', async ({
    page,
  }) => {
    const engine = await openFlowEditor(page)
    expect((await engine.pointers('scripts', scriptName)).active).toBe(
      originalScript.active,
    )
    const result = await runWithScript(page, new RegExp(`^Revision ${stored}:`))
    const run = await runIdOf(page)
    await result.getByRole('tab', { name: 'Logs' }).click()
    await expect(result.getByRole('log')).toContainText(logLine)
    await closeDetails(page)
    await expect(step(page, 'first').locator('.flow-node')).toHaveAttribute(
      'data-status',
      'succeeded',
    )

    const detail = await engine.json<{
      run: { trigger: string; mode: string }
    }>(`/orchestrator/flow-runs/${run}`)
    expect(detail.run.trigger).toBe('test')
    expect(detail.run.mode).toBe('dry-run')
    expect((await engine.pointers('flows', flowName)).active).toBe(
      originalFlow!.active,
    )
  })
})
