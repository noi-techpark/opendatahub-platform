import { expect, type Browser, type Locator, type Page } from '@playwright/test'
import { Engine, openEngine } from './flows-support.ts'
import { scratchScript, sourceStamped } from './script-edit-support.ts'
import { writer } from './support.ts'
import { optionLabels, pick } from './select.ts'

/**
 * The edit loops work on scratch artefacts so that the seeded `content` flow and its scripts get
 * no new revisions. The engine cannot delete a revision, so the scratch flow and script are
 * created when missing and only ever gain inactive revisions; a revision is active only inside a
 * spec, and `restoreActive` puts back what was active before.
 */
export const flowName = 'e2e-backoffice-flow-edit'
export const scriptName = scratchScript
export const target = 'museums.pois'
export const flowEdit = `/catalog/pipelines/flows/${flowName}/edit`

const scratchFlow = `format: 1
name: ${flowName}
description: Scratch flow of the browser specs. It has no binding and is never left active.
target: distribution
steps:
  - id: first
    kind: script
    uses: ${scriptName}
    outputs:
      note: {type: string, description: Always set by the scratch script.}
  - id: last
    kind: script
    uses: ${scriptName}
    outputs:
      note: {type: string, description: Always set by the scratch script.}
    after: [first]
`

// The canvas needs room: its connection handles are a few pixels wide at the zoom that fits.
export const wideViewport = { width: 2400, height: 1400 }

export interface Pointer {
  /** Absent for a flow or script that was never activated. */
  active?: number
  latest: number
}

/** Creates the scratch script and flow when an earlier run has not. */
export async function ensureScratch(engine: Engine) {
  const script = await engine.findPointers('scripts', scriptName)
  if (!script) {
    await engine.storeScript(
      scriptName,
      sourceStamped('created'),
      'Scratch script of the browser specs',
    )
  } else if (
    !(await engine.scriptSource(scriptName, script.latest)).includes('"note"')
  ) {
    await engine.storeScript(
      scriptName,
      sourceStamped('with an output'),
      'Scratch script sets the output the scratch flow declares',
      script.latest,
    )
  }
  if (!(await engine.findPointers('flows', flowName))) {
    await engine.storeFlow(
      flowName,
      scratchFlow,
      'Scratch flow of the browser specs',
    )
  }
}

export async function openFlowEditor(page: Page) {
  const engine = await openEngine(page, writer, flowEdit)
  await expect(page.locator('.vue-flow__node').first()).toBeVisible()
  await expect(page.getByTestId('pane-canvas')).toBeVisible()
  await expect(page.getByText('Loading…')).toHaveCount(0)
  return engine
}

export function step(page: Page, id: string) {
  return page.locator(`.vue-flow__node[data-id="${id}"]`)
}

export async function chooseFromMenu(page: Page, item: string) {
  await page.getByTestId('more-menu').click()
  await page.getByRole('menuitem', { name: item }).click()
}

export async function closeModal(page: Page) {
  await page.getByTestId('close-panel').click()
  await expect(page.getByTestId('modal-panel')).toHaveCount(0)
}

export async function editorText(page: Page, selector: string) {
  return page.locator(`${selector} .cm-content`).evaluate((content) =>
    (
      content as unknown as {
        cmTile: { view: { state: { doc: { toString(): string } } } }
      }
    ).cmTile.view.state.doc.toString(),
  )
}

/** Opens the code in its modal, reads it and closes it again. */
export async function yamlText(page: Page) {
  await chooseFromMenu(page, 'Code')
  await expect(page.getByTestId('yaml-editor')).toBeVisible()
  const text = await editorText(page, '[data-testid="yaml-editor"]')
  await closeModal(page)
  return text
}

/** The node details of a step, opened with a double click. */
export async function openDetails(page: Page, id: string) {
  await step(page, id).dblclick()
  const details = page.getByTestId('node-details')
  await expect(details).toBeVisible()
  return details
}

export async function closeDetails(page: Page) {
  await page.getByTestId('ndv-close').click()
  await expect(page.getByTestId('node-details')).toHaveCount(0)
}

/** Drags a connection from the output handle of one step to the input handle of another. */
export async function dragConnection(page: Page, from: string, to: string) {
  const handle = (id: string, side: 'in' | 'out') =>
    step(page, id).locator(`.vue-flow__handle[data-handleid="${side}"]`)
  await page.locator('.flow-canvas').scrollIntoViewIfNeeded()
  await handle(from, 'out').dragTo(handle(to, 'in'), { force: true })
}

/** Takes a step type or script from the nodes panel by its name; the step goes after the selected one. */
export async function addStepFromPalette(page: Page, uses: string) {
  await page.getByTestId('open-picker').click()
  const panel = page.getByTestId('nodes-panel')
  await panel.getByLabel('Find a step or script').fill(uses)
  await panel.locator(`[data-entry$=":${uses}"]`).click()
}

export async function saveRevision(page: Page, message: string) {
  await page.getByTestId('save-button').click()
  const dialog = page.getByRole('dialog', { name: 'Save as a new revision' })
  await dialog.getByLabel('What changed').fill(message)
  await dialog.getByRole('button', { name: 'Save revision' }).click()
  await expect(dialog).toBeHidden()
}

export async function openRevisions(page: Page) {
  await page.getByTestId('revisions-button').click()
  await expect(page.getByTestId('modal-panel')).toContainText('Revisions')
}

/** Every option of a test run is in the modal the Test flow popover leads to. */
export async function openTestRun(page: Page) {
  await page.getByTestId('test-flow-button').click()
  await page.getByRole('button', { name: 'More options' }).click()
  return page.getByRole('form', { name: 'Test run' })
}

/**
 * Chooses the revision of the scratch script a test run uses: the scratch script is never active,
 * so a run has to name one.
 */
export async function chooseScript(form: Locator, match: RegExp) {
  const select = form
    .locator(`[data-script="${scriptName}"]`)
    .getByRole('combobox')
  const labels = await optionLabels(select)
  const revisionOf = (label: string) => Number(/(\d+)/.exec(label)?.[1] ?? 0)
  const found = labels
    .map((label) => label.trim())
    .filter((label) => match.test(label))
    .sort((a, b) => revisionOf(b) - revisionOf(a))[0]
  if (!found) throw new Error(`No script choice matches ${match}: ${labels}`)
  await pick(select, { label: found })
}

/** The id of the run shown on the canvas, from the link to its page. */
export async function runIdOf(page: Page) {
  const link = page
    .getByTestId('run-overlay')
    .getByRole('link', { name: 'Open the run page' })
  const id = (await link.getAttribute('href'))?.split('/').pop()
  if (!id) throw new Error('The test result has no run page link.')
  return decodeURIComponent(id)
}

/**
 * Puts the active revision of the scratch flow back as it was (none, when it never had one), from
 * a page of its own, so a failed spec cannot leave it on a revision it stored.
 */
export async function restoreActive(
  browser: Browser,
  baseURL: string | undefined,
  original: Pointer | undefined,
) {
  if (!original) return
  const context = await browser.newContext({ baseURL })
  try {
    const page = await context.newPage()
    const engine = await openEngine(page, writer, '/catalog/pipelines/flows')
    const now = await engine.pointers('flows', flowName)
    if (now.active !== original.active) {
      if (original.active === undefined) {
        await engine.deactivate(
          'flows',
          flowName,
          'Restore after the browser e2e',
        )
      } else {
        await engine.activate(
          'flows',
          flowName,
          original.active,
          'Restore after the browser e2e',
        )
      }
    }
    const restored = await engine.pointers('flows', flowName)
    expect(
      restored.active,
      `the active revision of ${flowName} is restored`,
    ).toBe(original.active)
  } finally {
    await context.close()
  }
}
