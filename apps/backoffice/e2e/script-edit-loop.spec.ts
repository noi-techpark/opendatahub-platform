import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  closeDetails,
  editorText,
  flowName,
  openDetails,
  openFlowEditor,
  openTestRun,
  restoreActive,
  reuseSource,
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

// The edit loop of a script on the live engine: the geometry step of `content` runs with an unsaved
// draft and then with a stored revision, both dry and reusing the outputs of an earlier run. The
// revision is stored but never activated, so no flow gets a new revision from it.

// Per run, so the edited source never equals a revision stored by an earlier run.
const logLine = `e2e: harmless log line ${new Date().toISOString()}`
const anchor = '    ctx.outputs.set("stats", stats)'

let originalScript: Pointer
let originalFlow: Pointer
let source = ''
let stored = 0

async function optionLabel(select: Locator, match: RegExp) {
  const labels = await select.locator('option').allTextContents()
  const found = labels.map((label) => label.trim()).find((l) => match.test(l))
  if (!found) throw new Error(`No script choice matches ${match}: ${labels}`)
  return found
}

// A test run that reuses the outputs of an earlier run, stops after the geometry step and runs it
// again with the chosen script. The result is the panel of that step.
async function reuseGeometry(page: Page, choice: RegExp) {
  const form = await openTestRun(page)
  await form.getByLabel('Distribution').fill(target)
  await form
    .getByLabel('Reuse the outputs of an earlier run')
    .selectOption(source)
  await form.getByLabel('Stop after step').selectOption('geometry')
  // The design system's checkbox is a hidden input under its label, which takes the click.
  await form.getByLabel('geometry', { exact: true }).check({ force: true })
  const script = form.locator(`[data-script="${scriptName}"] select`)
  await script.selectOption({ label: await optionLabel(script, choice) })
  await expect(form.getByRole('checkbox', { name: /^Dry run/ })).toBeChecked()
  await form.getByRole('button', { name: 'Start dry run' }).click()
  await expect(page.getByTestId('test-run-result')).toContainText('Succeeded', {
    timeout: 120_000,
  })
  const result = await openDetails(page, 'geometry')
  await expect(result.getByTestId('ndv-input-source')).toContainText(
    'Values from run',
  )
  return result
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
    originalScript = await engine.pointers('scripts', scriptName)
    originalFlow = await engine.pointers('flows', flowName)
    source = await reuseSource(engine)
  } finally {
    await context.close()
  }
})

test.afterAll(async ({ browser, baseURL }) => {
  await restoreActive(browser, baseURL, [
    { kind: 'scripts', name: scriptName, active: originalScript.active },
    { kind: 'flows', name: flowName, active: originalFlow.active },
  ])
})

test.describe('the script editor and the edit loop on the live engine', () => {
  test('runs the geometry step with the unsaved draft, reusing the other steps, and stores the script', async ({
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
    // Later revisions may be junk from earlier runs; the active one is the source to edit.
    if (originalScript.latest !== originalScript.active) {
      await page.getByRole('tab', { name: 'Revisions' }).click()
      await page
        .getByRole('button', {
          name: `Load in editor, revision ${originalScript.active}`,
        })
        .click()
      await page.getByRole('tab', { name: 'Source' }).click()
    }
    const text = await editorText(page, '[data-test="code-editor"]')
    expect(text).toContain(anchor)
    await replaceSource(
      page,
      text.replace(anchor, `    ctx.log.info("${logLine}")\n${anchor}`),
    )
    await expect(page.locator('[data-test="dirty"]')).toBeVisible()

    await page.getByRole('link', { name: 'View script' }).click()
    await page.getByRole('link', { name: flowName, exact: true }).click()
    await page.getByRole('link', { name: 'Edit flow' }).click()
    await expect(page.locator('.vue-flow__node').first()).toBeVisible()

    const draftResult = await reuseGeometry(page, /^Unsaved draft/)
    await draftResult.getByRole('tab', { name: 'Logs' }).click()
    await expect(draftResult.getByRole('log')).toContainText(logLine)
    await draftResult.getByRole('tab', { name: 'Output' }).click()
    await expect(draftResult.locator('[data-output="features"]')).toBeVisible()
    await expect(draftResult.locator('[data-output="stats"]')).toBeVisible()

    await draftResult.getByRole('tab', { name: 'Script', exact: true }).click()
    await draftResult
      .getByRole('link', { name: 'Open the script page' })
      .click()
    await expect(page.locator('[data-test="dirty"]')).toBeVisible()
    expect(await editorText(page, '[data-test="code-editor"]')).toContain(
      logLine,
    )

    await page.getByLabel('What changed').fill('e2e: log a line before stats')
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

  test('runs the geometry step with the stored, inactive revision and compares the outputs', async ({
    page,
  }) => {
    const engine = await openFlowEditor(page)
    expect((await engine.pointers('scripts', scriptName)).active).toBe(
      originalScript.active,
    )
    const result = await reuseGeometry(page, new RegExp(`^Revision ${stored}:`))
    const run = await runIdOf(page)
    await result.getByRole('tab', { name: 'Logs' }).click()
    await expect(result.getByRole('log')).toContainText(logLine)
    await result.getByRole('tab', { name: 'Output' }).click()
    await expect(result.locator('[data-output="features"]')).toBeVisible()
    await closeDetails(page)
    await expect(step(page, 'geometry').locator('.flow-node')).toHaveAttribute(
      'data-status',
      'succeeded',
    )

    const detail = await engine.json<{
      run: { trigger: string; mode: string; reuseFrom: string }
    }>(`/orchestrator/flow-runs/${run}`)
    expect(detail.run.trigger).toBe('test')
    expect(detail.run.mode).toBe('dry-run')
    expect(detail.run.reuseFrom).toBe(source)
    expect((await engine.pointers('flows', flowName)).active).toBe(
      originalFlow.active,
    )
  })
})
