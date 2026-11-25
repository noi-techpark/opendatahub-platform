import { expect, type Browser, type Page } from '@playwright/test'
import { Engine, openEngine } from './flows-support.ts'
import { writer } from './support.ts'

export const flowName = 'content'
export const scriptName = 'content.geometry'
export const target = 'museums.pois'
export const flowEdit = `/catalog/pipelines/flows/${flowName}/edit`

// The canvas needs room: its connection handles are a few pixels wide at the zoom that fits.
export const wideViewport = { width: 2400, height: 1400 }

export interface Pointer {
  active: number
  latest: number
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

/** The id of the run shown on the canvas, from the link to its page. */
export async function runIdOf(page: Page) {
  const link = page
    .getByTestId('run-overlay')
    .getByRole('link', { name: 'Open the run page' })
  const id = (await link.getAttribute('href'))?.split('/').pop()
  if (!id) throw new Error('The test result has no run page link.')
  return decodeURIComponent(id)
}

export async function bindingRevision(engine: Engine) {
  const found = await engine.json<{
    flows: { flow: string; revision: number }[]
  }>(`/orchestrator/distributions/${target}/flows`)
  return found.flows.find((entry) => entry.flow === flowName)?.revision
}

interface RunItem {
  id: string
  queuedAt: string
  outputsExpired: boolean
}

/** The newest succeeded run of the content flow on the target whose outputs a test run can still reuse. */
export async function reuseSource(engine: Engine) {
  const found: RunItem[] = []
  for (const trigger of ['', '&trigger=test']) {
    const list = await engine.json<{ items: RunItem[] }>(
      `/orchestrator/flow-runs?flow=${flowName}&distributionId=${target}&status=succeeded&limit=10${trigger}`,
    )
    found.push(...list.items)
  }
  const usable = found
    .filter((run) => !run.outputsExpired)
    .sort((a, b) => b.queuedAt.localeCompare(a.queuedAt))
  return usable[0]?.id ?? (await engine.dryRun(flowName, target))
}

/**
 * Puts the active revision of a flow or script back as it was, from a page of its own, so a failed
 * spec cannot leave the stack on a revision it stored.
 */
export async function restoreActive(
  browser: Browser,
  baseURL: string | undefined,
  originals: { kind: 'flows' | 'scripts'; name: string; active: number }[],
) {
  const context = await browser.newContext({ baseURL })
  try {
    const page = await context.newPage()
    const engine = await openEngine(page, writer, '/catalog/pipelines/flows')
    for (const original of originals) {
      const now = await engine.pointers(original.kind, original.name)
      if (now.active !== original.active) {
        await engine.activate(
          original.kind,
          original.name,
          original.active,
          'Restore after the browser e2e',
        )
      }
      const restored = await engine.pointers(original.kind, original.name)
      expect(
        restored.active,
        `the active revision of ${original.name} is restored`,
      ).toBe(original.active)
    }
  } finally {
    await context.close()
  }
}
