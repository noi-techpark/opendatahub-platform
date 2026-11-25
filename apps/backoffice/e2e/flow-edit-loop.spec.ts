import { expect, test, type Page } from '@playwright/test'
import {
  addStepFromPalette,
  bindingRevision,
  chooseFromMenu,
  closeDetails,
  closeModal,
  dragConnection,
  flowName,
  openDetails,
  openFlowEditor,
  openRevisions,
  openTestRun,
  restoreActive,
  runIdOf,
  saveRevision,
  step,
  target,
  wideViewport,
  yamlText,
  type Pointer,
} from './edit-loop-support.ts'
import type { Engine } from './flows-support.ts'
import { openEngine } from './flows-support.ts'
import { writer } from './support.ts'

// The edit loop of the flow editor on the live engine: it stores a revision of `content`, test-runs
// it dry, activates it and rolls back. The stored revision stays (the engine cannot delete one) but
// is never left active: the active revision of `content` is put back, also when a step fails.

const added = 'geo-summarize'

let original: Pointer
let stored = 0

function stepYaml(text: string, id: string) {
  const start = text.indexOf(`- id: ${id}\n`)
  const next = text.indexOf('\n  - id:', start + 1)
  return text.slice(start, next < 0 ? undefined : next)
}

async function problemsClear(page: Page) {
  await chooseFromMenu(page, 'Problems')
  await expect(page.getByText('No problems')).toBeVisible()
  await closeModal(page)
}

// The latest revision may hold the step this spec adds, from an earlier run; the active one never does.
async function loadActiveRevision(page: Page) {
  if (original.latest === original.active) return
  await openRevisions(page)
  await page
    .getByRole('button', {
      name: `Load in editor, revision ${original.active}`,
    })
    .click()
  await closeModal(page)
  // The base follows once the editor has refetched the flow; saving before that would be stale.
  await expect(page.getByTestId('base')).toContainText(
    `From revision ${original.latest}`,
  )
  await expect(step(page, added)).toHaveCount(0)
}

test.describe.configure({ mode: 'serial' })
test.use({ viewport: wideViewport })

test.beforeAll(async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL })
  try {
    const page = await context.newPage()
    const engine = await openEngine(page, writer, '/catalog/pipelines/flows')
    original = await engine.pointers('flows', flowName)
  } finally {
    await context.close()
  }
})

test.afterAll(async ({ browser, baseURL }) => {
  await restoreActive(browser, baseURL, [
    { kind: 'flows', name: flowName, active: original.active },
  ])
})

test.describe('the flow editor on the live engine', () => {
  test('adds a step after geometry from the nodes panel, wired by name, then discards it', async ({
    page,
  }) => {
    await openFlowEditor(page)
    await step(page, 'geometry').click()
    await page.getByTestId('open-picker').focus()
    await page.keyboard.press('Enter')
    await page.getByLabel('Find a step or script').fill('geo.summarize')
    await page.locator('[data-entry$=":geo.summarize"]').focus()
    await page.keyboard.press('Enter')
    const message = page.getByTestId('canvas-message')
    await expect(message).toContainText(
      /^Added Measure the map extent as step geo-summarize(-\d+)?\./,
    )
    const fresh = /as step (\S+?)\./.exec(
      (await message.textContent()) ?? '',
    )![1]!
    await expect(step(page, fresh)).toBeVisible()
    await expect(page.getByTestId('dirty')).toBeVisible()
    expect(stepYaml(await yamlText(page), fresh)).toContain(
      '${steps.geometry.outputs.features}',
    )

    await page.getByTestId('dirty').click()
    await page.getByRole('button', { name: 'Discard changes' }).click()
    await closeModal(page).catch(() => undefined)
    await expect(step(page, fresh)).toHaveCount(0)
    await expect(page.getByTestId('dirty')).toHaveCount(0)
  })

  test('adds a step between geometry and tiles by drag and keyboard and stores it', async ({
    page,
  }) => {
    await openFlowEditor(page)
    await loadActiveRevision(page)
    await step(page, 'geometry').click()
    await addStepFromPalette(page, 'geo.summarize')
    await expect(step(page, added)).toBeVisible()

    // A name that differs per run keeps the revision from equalling one stored by an earlier run.
    const name = `Summary of the features, e2e ${new Date().toISOString()}`
    const details = await openDetails(page, added)
    await details.getByLabel('Step name').fill(name)
    await details.getByLabel('Step name').press('Enter')
    await closeDetails(page)
    await expect(step(page, added)).toContainText('Summary of the features')

    await dragConnection(page, added, 'tiles')
    await expect(page.getByTestId('canvas-message')).toContainText(
      'tiles now waits for geo-summarize',
    )
    await closeDetails(page)

    const text = await yamlText(page)
    expect(stepYaml(text, added)).toContain(
      '${steps.geometry.outputs.features}',
    )
    expect(stepYaml(text, 'tiles')).toContain(`after: [${added}]`)
    await problemsClear(page)

    await saveRevision(page, 'e2e: summarise after geometry')
    const notice = page.getByTestId('notice')
    await expect(notice).toContainText(
      /Stored revision \d+\. It is not active yet\./,
    )
    stored = Number(
      /revision (\d+)/.exec((await notice.textContent()) ?? '')![1],
    )
    expect(stored).toBeGreaterThan(original.latest)
    await expect(page.getByTestId('base')).toContainText(
      `From revision ${stored}`,
    )
    await openRevisions(page)
    await expect(
      page.getByRole('row').filter({
        has: page.locator(`[data-revision="${stored}"]`),
      }),
    ).toContainText('e2e: summarise after geometry')
  })

  test('test-runs the stored flow dry against museums.pois', async ({
    page,
  }) => {
    const engine = await openFlowEditor(page)
    await openRevisions(page)
    await page
      .getByRole('button', { name: `Load in editor, revision ${stored}` })
      .click()
    await closeModal(page)
    await expect(step(page, added)).toBeVisible()
    const form = await openTestRun(page)
    await form.getByLabel('Distribution').fill(target)
    await expect(page.getByTestId('binding-note')).toContainText(
      `at revision ${original.active}`,
    )
    await form.getByRole('button', { name: 'Start dry run' }).click()
    const result = page.getByTestId('test-run-result')
    await expect(result).toContainText('Dry run')
    await expect(result).toContainText('Succeeded', { timeout: 120_000 })
    const dryRun = await runIdOf(page)
    await expect(step(page, added).locator('.flow-node')).toHaveAttribute(
      'data-status',
      'succeeded',
    )
    await expect(step(page, 'write').locator('.flow-node')).toHaveAttribute(
      'data-status',
      'succeeded',
    )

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

    await openRevisions(page)
    await page
      .getByRole('button', { name: `Activate revision ${stored}` })
      .first()
      .click()
    const activate = modal(`Activate revision ${stored} of ${flowName}?`)
    await expect(activate).toBeVisible()
    await activate
      .getByRole('button', { name: 'Activate', exact: true })
      .click()
    const activated = `Revision ${stored} of ${flowName} is active`
    await expect(modal(activated)).toBeVisible()
    await closeOf(activated).click()
    expect((await engine.pointers('flows', flowName)).active).toBe(stored)
    expect(await bindingRevision(engine)).toBe(stored)
    await openRevisions(page)
    await expect(
      page.locator(`[data-revision="${stored}"]`).getByText('Active'),
    ).toBeVisible()

    await page
      .getByRole('button', { name: `Activate revision ${original.active}` })
      .click()
    const rollback = modal(
      `Roll ${flowName} back to revision ${original.active}?`,
    )
    await expect(rollback).toBeVisible()
    await expect(body.getByTestId('script-note')).toBeVisible()
    await expect(body.getByTestId('invalid-bindings')).toHaveCount(0)
    await body.getByLabel('Why').fill('e2e: roll back')
    await rollback.getByRole('button', { name: 'Roll back' }).click()
    const rolledBack = `Revision ${original.active} of ${flowName} is active`
    await expect(modal(rolledBack)).toBeVisible()
    await closeOf(rolledBack).click()
    await openRevisions(page)

    const now = await engine.pointers('flows', flowName)
    expect(now.active).toBe(original.active)
    expect(now.latest).toBe(stored)
    expect(await bindingRevision(engine), 'bindings still resolve').toBe(
      original.active,
    )
    await expect(
      page.locator(`[data-revision="${original.active}"]`).getByText('Active'),
    ).toBeVisible()
    await expect(
      page.locator(`[data-revision="${stored}"]`).getByText('Active'),
    ).toHaveCount(0)
    await closeModal(page)
    const toggle = page.getByTestId('activate-toggle')
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await expect(toggle).toBeEnabled()
  })
})
