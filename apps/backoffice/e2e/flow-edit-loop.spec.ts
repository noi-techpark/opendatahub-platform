import { expect, test, type Page } from '@playwright/test'
import {
  addStepFromPalette,
  chooseFromMenu,
  chooseScript,
  closeDetails,
  closeModal,
  dragConnection,
  ensureScratch,
  flowName,
  openDetails,
  openFlowEditor,
  openRevisions,
  openTestRun,
  restoreActive,
  runIdOf,
  saveRevision,
  scriptName,
  step,
  target,
  wideViewport,
  yamlText,
  type Pointer,
} from './edit-loop-support.ts'
import { openEngine, type Engine } from './flows-support.ts'
import { writer } from './support.ts'
import { enterText } from './select.ts'

// The edit loop of the flow editor on the live engine, on the scratch flow: it stores a revision,
// test-runs it dry, activates it and rolls back. The stored revisions stay (the engine cannot
// delete one) but only on the scratch flow, which is left as it was found, inactive if it was.

const added = scriptName.replaceAll('.', '-')

let original: Pointer | undefined
let stored = 0
let base = 1

function stepYaml(text: string, id: string) {
  const start = text.indexOf(`- id: ${id}\n`)
  const next = text.indexOf('\n  - id:', start + 1)
  return text.slice(start, next < 0 ? undefined : next)
}

// A script step added from the nodes panel does not declare its outputs yet, which a flow needs.
async function declareOutputs(page: Page, id: string) {
  const text = await yamlText(page)
  const block = stepYaml(text, id)
  const declared = `${block.trimEnd()}\n    outputs:\n      note: {type: string, description: Always set by the scratch script.}`
  await chooseFromMenu(page, 'Code')
  await page.getByRole('textbox', { name: /^YAML of/ }).click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(text.replace(block, declared))
  await closeModal(page)
}

async function problemsClear(page: Page) {
  await chooseFromMenu(page, 'Problems')
  await expect(page.getByText('No problems')).toBeVisible()
  await closeModal(page)
}

// The latest revision may hold the step this spec adds, from an earlier run; the first one never does.
async function loadFirstRevision(page: Page) {
  await openRevisions(page)
  await page
    .getByRole('button', { name: 'Load in editor, revision 1', exact: true })
    .click()
  await closeModal(page)
  await expect(step(page, added)).toHaveCount(0)
}

test.describe.configure({ mode: 'serial' })
test.use({ viewport: wideViewport })

test.beforeAll(async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL })
  try {
    const page = await context.newPage()
    const engine = await openEngine(page, writer, '/catalog/pipelines/flows')
    await ensureScratch(engine)
    original = await engine.pointers('flows', flowName)
    base = original.active ?? 1
  } finally {
    await context.close()
  }
})

test.afterAll(async ({ browser, baseURL }) => {
  await restoreActive(browser, baseURL, original)
})

test.describe('the flow editor on the live engine', () => {
  test('adds a step after the first one from the nodes panel, then discards it', async ({
    page,
  }) => {
    await openFlowEditor(page)
    await step(page, 'first').click()
    await page.getByTestId('open-picker').focus()
    await page.keyboard.press('Enter')
    await page.getByLabel('Find a step or script').fill(scriptName)
    await page.locator(`[data-entry$=":${scriptName}"]`).focus()
    await page.keyboard.press('Enter')
    const message = page.getByTestId('canvas-message')
    await expect(message).toContainText(/^Added .* as step \S+\./)
    const fresh = /as step (\S+?)\./.exec(
      (await message.textContent()) ?? '',
    )![1]!
    await expect(step(page, fresh)).toBeVisible()
    await expect(page.getByTestId('dirty')).toBeVisible()
    expect(stepYaml(await yamlText(page), fresh)).toContain('kind: script')

    await page.getByTestId('dirty').click()
    await page.getByRole('button', { name: 'Discard changes' }).click()
    await closeModal(page).catch(() => undefined)
    await expect(step(page, fresh)).toHaveCount(0)
    await expect(page.getByTestId('dirty')).toHaveCount(0)
  })

  test('adds a step before the last one by drag and keyboard and stores it', async ({
    page,
  }) => {
    await openFlowEditor(page)
    await loadFirstRevision(page)
    await step(page, 'first').click()
    await addStepFromPalette(page, scriptName)
    await expect(step(page, added)).toBeVisible()

    // A name that differs per run keeps the revision from equalling one stored by an earlier run.
    const name = `Scratch step, e2e ${new Date().toISOString()}`
    const details = await openDetails(page, added)
    await details.getByLabel('Step name').fill(name)
    await details.getByLabel('Step name').press('Enter')
    await closeDetails(page)
    await expect(step(page, added)).toContainText('Scratch step')

    await dragConnection(page, added, 'last')
    await expect(page.getByTestId('canvas-message')).toContainText(
      `last now waits for ${added}`,
    )
    await closeDetails(page)

    await declareOutputs(page, added)
    const text = await yamlText(page)
    expect(stepYaml(text, 'last')).toContain(`${added}`)
    await problemsClear(page)

    await saveRevision(page, 'e2e: a step before the last one')
    const notice = page.getByTestId('notice')
    await expect(notice).toContainText(
      /Stored revision \d+\. It is not active yet\./,
    )
    stored = Number(
      /revision (\d+)/.exec((await notice.textContent()) ?? '')![1],
    )
    expect(stored).toBeGreaterThan(original!.latest)
    await expect(page.getByTestId('base')).toContainText(
      `From revision ${stored}`,
    )
    await openRevisions(page)
    await expect(
      page.getByRole('row').filter({
        has: page.locator(`[data-revision="${stored}"]`),
      }),
    ).toContainText('e2e: a step before the last one')
  })

  test('test-runs the stored flow dry against museums.pois', async ({
    page,
  }) => {
    const engine = await openFlowEditor(page)
    await openRevisions(page)
    await page
      .getByRole('button', {
        name: `Load in editor, revision ${stored}`,
        exact: true,
      })
      .click()
    await closeModal(page)
    await expect(step(page, added)).toBeVisible()
    const form = await openTestRun(page)
    await enterText(form.getByLabel('Distribution'), target)
    await chooseScript(form, /^Revision \d+:/)
    await form.getByRole('button', { name: 'Start dry run' }).click()
    const result = page.getByTestId('test-run-result')
    await expect(result).toContainText('Dry run')
    await expect(result).toContainText('Succeeded', { timeout: 120_000 })
    const dryRun = await runIdOf(page)
    for (const id of ['first', added, 'last']) {
      await expect(step(page, id).locator('.flow-node')).toHaveAttribute(
        'data-status',
        'succeeded',
      )
    }

    const detail = await engine.json<{
      run: { mode: string; trigger: string; revision: number }
    }>(`/orchestrator/flow-runs/${dryRun}`)
    expect(detail.run.mode).toBe('dry-run')
    expect(detail.run.trigger).toBe('test')
    expect(detail.run.revision).toBeGreaterThan(0)
  })

  test('activates the new revision and rolls back to the one before', async ({
    page,
  }) => {
    const engine: Engine = await openFlowEditor(page)
    // The dialog's title names it, and its buttons sit in the footer, outside the body.
    const modal = (name: string) => page.getByRole('dialog', { name })
    const body = page.getByTestId('flow-activate-dialog')
    const closeOf = (name: string) =>
      modal(name).getByRole('button', { name: 'Close' }).last()

    async function activate(revision: number) {
      await openRevisions(page)
      await page
        .getByRole('button', {
          name: `Activate revision ${revision}`,
          exact: true,
        })
        .click()
      const dialog = modal(`Activate revision ${revision} of ${flowName}?`)
      await expect(dialog).toBeVisible()
      await dialog
        .getByRole('button', { name: 'Activate', exact: true })
        .click()
      const done = `Revision ${revision} of ${flowName} is active`
      await expect(modal(done)).toBeVisible()
      await closeOf(done).click()
    }

    if (original!.active === undefined) await activate(base)
    await activate(stored)
    expect((await engine.pointers('flows', flowName)).active).toBe(stored)
    await openRevisions(page)
    await expect(
      page.locator(`[data-revision="${stored}"]`).getByText('Active'),
    ).toBeVisible()

    await page
      .getByRole('button', { name: `Activate revision ${base}`, exact: true })
      .click()
    const rollback = modal(`Roll ${flowName} back to revision ${base}?`)
    await expect(rollback).toBeVisible()
    await expect(body.getByTestId('script-note')).toBeVisible()
    await expect(body.getByTestId('invalid-bindings')).toHaveCount(0)
    await body.getByLabel('Why').fill('e2e: roll back')
    await rollback.getByRole('button', { name: 'Roll back' }).click()
    const rolledBack = `Revision ${base} of ${flowName} is active`
    await expect(modal(rolledBack)).toBeVisible()
    await closeOf(rolledBack).click()
    await openRevisions(page)

    const now = await engine.pointers('flows', flowName)
    expect(now.active).toBe(base)
    expect(now.latest).toBe(stored)
    await expect(
      page.locator(`[data-revision="${base}"]`).getByText('Active'),
    ).toBeVisible()
    await expect(
      page.locator(`[data-revision="${stored}"]`).getByText('Active'),
    ).toHaveCount(0)
    await closeModal(page)
    await expect(page.getByTestId('activate-toggle')).toBeEnabled()
  })
})
