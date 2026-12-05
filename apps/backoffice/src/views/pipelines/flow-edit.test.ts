import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { DOMWrapper, type VueWrapper } from '@vue/test-utils'
import { forEachDiagnostic } from '@codemirror/lint'
import { EditorView } from '@codemirror/view'
import { VueFlow } from '@xyflow/vue'
import { http, HttpResponse } from 'msw'
import { server } from '../../../test/mocks/server.ts'
import {
  enterText,
  listedRows,
  pickRow,
  typeInto,
} from '@opendatahub/catalog-ui/testing/search-select'
import { mountApp, settle } from '../../../test/support.ts'
import type { Role } from '../../access/roles.ts'
import {
  resetScriptDrafts,
  useScriptDrafts,
} from '../../composables/use-script-drafts.ts'

type Scope = VueWrapper | DOMWrapper<Element>

interface Seen {
  method: string
  path: string
  search: URLSearchParams
  body?: unknown
}

const edit = '/catalog/pipelines/flows/content/edit'

// The page and the layout engine load on demand; the first test must not pay for that, and a
// loaded machine gets time for the tests that wait on timers and streams.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 })
beforeAll(async () => {
  await import('./FlowEditView.vue')
  await import('elkjs/lib/elk.bundled.js')
})
let cleanup: (() => void) | undefined
const seen: Seen[] = []

let roles: Role[] | undefined

beforeEach(() => {
  seen.length = 0
  server.events.on('request:start', async ({ request }) => {
    const url = new URL(request.url)
    seen.push({
      method: request.method,
      path: decodeURIComponent(url.pathname),
      search: url.searchParams,
      body: ['POST', 'PUT'].includes(request.method)
        ? await request
            .clone()
            .json()
            .catch(() => undefined)
        : undefined,
    })
  })
})

afterEach(() => {
  cleanup?.()
  cleanup = undefined
  server.events.removeAllListeners()
  roles = undefined
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  resetScriptDrafts()
})

function signInAs(held: Role[]) {
  roles = held
}

async function open(path = edit, wait = 12, code = true) {
  const mounted = await mountApp(path, roles ? { roles } : {})
  cleanup = mounted.cleanup
  await settle(wait)
  if (code && mounted.wrapper.find('[data-testid="more-menu"]').exists())
    await openCode(mounted.wrapper)
  return mounted
}

const menuLabels: Record<string, string> = {
  settings: 'Flow settings',
  code: 'Code',
  problems: 'Problems',
  revisions: 'Revisions',
  download: 'Download YAML',
}

// The menu of the design system opens on a key and lists its items in a portal.
async function openMenu(wrapper: VueWrapper) {
  await wrapper
    .find('[data-testid="more-menu"] button')
    .trigger('keydown', { key: 'Enter' })
  await settle(2)
}

function menuItems() {
  return [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')]
}

async function chooseFromMenu(wrapper: VueWrapper, id: string) {
  await openMenu(wrapper)
  const item = menuItems().find((entry) =>
    entry.textContent?.startsWith(menuLabels[id]!),
  )
  if (!item) throw new Error(`No menu item ${id}`)
  item.click()
  await settle(4)
}

// A dialog of the design system is teleported to the end of the page.
function openDialog() {
  return new DOMWrapper(
    document.body.querySelector(
      '[role="dialog"][data-state="open"]',
    ) as Element,
  )
}

async function openCode(wrapper: VueWrapper) {
  if (wrapper.find('[data-testid="yaml-editor"]').exists()) return
  await chooseFromMenu(wrapper, 'code')
}

async function openRevisions(wrapper: VueWrapper) {
  await wrapper.find('[data-testid="revisions-button"]').trigger('click')
  await settle(6)
}

async function openTestPopover(wrapper: VueWrapper) {
  await wrapper.find('[data-testid="test-flow-button"]').trigger('click')
  await settle(6)
}

// Every option of a test run is in the modal the popover leads to.
async function openTest() {
  const opened = await open()
  await openTestPopover(opened.wrapper)
  await button(
    opened.wrapper.find('[data-testid="test-flow-popover"]') as never,
    'More options',
  ).trigger('click')
  await settle(6)
  return opened
}

async function openTrigger(path = edit) {
  const opened = await open(path, 12, false)
  await selectStep(opened.wrapper, '@trigger')
  await settle(6)
  return opened
}

async function openExecutions(wrapper: VueWrapper) {
  await wrapper.find('#flow-view-tab-executions').trigger('click')
  await settle(12)
}

function button(scope: Scope, text: string) {
  const found = scope
    .findAll('button')
    .find(
      (item) =>
        item.text().includes(text) ||
        item.attributes('aria-label')?.includes(text),
    )
  if (!found) throw new Error(`No button ${text}`)
  return found
}

function hasButton(scope: Scope, text: string) {
  return scope
    .findAll('button')
    .some(
      (item) =>
        item.text().includes(text) ||
        item.attributes('aria-label')?.includes(text),
    )
}

const requestsTo = (method: string, path: string | RegExp) =>
  seen.filter(
    (item) =>
      item.method === method &&
      (typeof path === 'string' ? item.path === path : path.test(item.path)),
  )

function editorOf(wrapper: VueWrapper) {
  return EditorView.findFromDOM(
    wrapper.find('[data-testid="yaml-editor"] .cm-editor')
      .element as HTMLElement,
  )!
}

const yamlText = (wrapper: VueWrapper) => editorOf(wrapper).state.doc.toString()

function setYaml(wrapper: VueWrapper, text: string) {
  const view = editorOf(wrapper)
  view.dispatch({
    changes: { from: 0, to: view.state.doc.length, insert: text },
  })
}

function canvasNodes(wrapper: VueWrapper) {
  return (wrapper.findComponent(VueFlow).props() as { nodes: { id: string }[] })
    .nodes
}

// A double click on a node opens the details of a step, or the bindings of the trigger.
async function selectStep(wrapper: VueWrapper, id: string) {
  wrapper.findComponent(VueFlow).vm.$emit('nodeDoubleClick', { node: { id } })
  await settle(4)
}

async function openScriptTab(wrapper: VueWrapper) {
  await wrapper.find('#ndv-params-tab-script').trigger('click')
  await settle(10)
}

async function connectAfter(wrapper: VueWrapper, from: string, to: string) {
  const reopenCode = wrapper.find('[data-testid="yaml-editor"]').exists()
  wrapper.findComponent(VueFlow).vm.$emit('connect', {
    source: from,
    sourceHandle: 'out',
    target: to,
    targetHandle: 'in',
  })
  await settle(3)
  // A connection made on the canvas opens the details of the step that now waits.
  const details = wrapper.find('[data-testid="ndv-close"]')
  if (details.exists()) {
    await details.trigger('click')
    await settle(3)
  }
  // The details and the code are panels of one parameter, so the details closed the code.
  if (reopenCode) await openCode(wrapper)
}

async function moveNode(wrapper: VueWrapper, id: string, x: number, y: number) {
  wrapper.findComponent(VueFlow).vm.$emit('nodeDragStop', {
    nodes: [{ id, position: { x, y } }],
  })
  await settle(3)
}

async function type(scope: Scope, label: string, value: string) {
  const field = scope
    .findAll('label')
    .find((item) => item.text().startsWith(label))
  if (!field) throw new Error(`No field ${label}`)
  const input = scope.find(`[id="${field.attributes('for')}"]`)
  if (input.attributes('role') === 'combobox') await enterText(input, value)
  else await input.setValue(value)
}

const saveDialog = () => openDialog()

async function closeOpenDialog() {
  const close = [
    ...document.querySelectorAll<HTMLElement>(
      '[role="dialog"][data-state="open"] button',
    ),
  ].find((item) => item.textContent?.trim() === 'Close')
  close?.click()
  await settle(3)
}

async function store(wrapper: VueWrapper, message = 'Skip tiles', name = '') {
  await wrapper.find('[data-testid="save-button"]').trigger('click')
  await settle(2)
  const dialog = saveDialog()
  if (name) await type(dialog as unknown as Scope, 'Flow name', name)
  await type(dialog as unknown as Scope, 'What changed', message)
  await dialog.find('form').trigger('submit')
  await settle(10)
}

const toggleTitle = (wrapper: VueWrapper) =>
  wrapper.find('[data-testid="active-state"] span[title]').attributes('title')

const base = (wrapper: VueWrapper) =>
  wrapper.find('[data-testid="base"]').text().replace(/\s+/g, ' ')

function problemDocument(
  status: number,
  kind: string,
  detail: string,
  extra: Record<string, unknown> = {},
) {
  return HttpResponse.json(
    {
      type: `https://opendatahub.com/problems/${kind}`,
      title: 'Problem',
      status,
      detail,
      ...extra,
    },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

const panelOf = (wrapper: VueWrapper) => {
  const details = wrapper.find('[data-testid="node-details"]')
  return details.exists()
    ? details
    : wrapper.find('[data-testid="modal-panel"]')
}
const nameOfStep = (wrapper: VueWrapper) =>
  (wrapper.find('#ndv-name').element as HTMLInputElement).value

describe('loading', () => {
  it('puts the newest revision on the canvas and names it as the base', async () => {
    const { wrapper } = await open()
    expect(wrapper.find('h1').text()).toBe('content')
    expect(base(wrapper)).toBe('From revision 8')
    expect(wrapper.find('[data-testid="active-badge"]').text()).toContain(
      'revision 7',
    )
    expect(yamlText(wrapper)).toContain('name: content')
    expect(yamlText(wrapper)).toContain('notIn: [realtime]')
    expect(canvasNodes(wrapper).map((node) => node.id)).toEqual([
      '@trigger',
      'fetch',
      'geometry',
      'tiles',
      'write',
    ])
    expect(wrapper.find('[data-testid="dirty"]').exists()).toBe(false)
    expect(wrapper.find('.cm-content').attributes('aria-label')).toBe(
      'YAML of content',
    )
  })

  it('opens on the canvas alone, with the code one click away', async () => {
    const { wrapper } = await open(edit, 12, false)
    expect(wrapper.find('.vue-flow').exists()).toBe(true)
    expect(wrapper.find('[data-testid="yaml-editor"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="node-details"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="modal-panel"]').exists()).toBe(false)
    await chooseFromMenu(wrapper, 'code')
    expect(wrapper.find('[data-testid="yaml-editor"]').exists()).toBe(true)
    await button(panelOf(wrapper), 'Close').trigger('click')
    await settle(3)
    expect(wrapper.find('[data-testid="yaml-editor"]').exists()).toBe(false)
  })

  it('has the Editor and Executions views, the flow name and revision, and the menu', async () => {
    const { wrapper } = await open(edit, 12, false)
    expect(
      wrapper
        .findAll('[role="tablist"][aria-label="Flow views"] [role="tab"]')
        .map((tab) => tab.text()),
    ).toEqual(['Editor', 'Executions'])
    expect(wrapper.find('[data-testid="runs-dock"]').exists()).toBe(false)
    await openMenu(wrapper)
    expect(menuItems().map((item) => item.textContent?.trim())).toEqual([
      'Flow settings',
      'Code',
      'Problems',
      'Revisions',
      'Download YAML',
    ])
  })

  it('says so when the flow does not exist', async () => {
    const { wrapper } = await open(
      '/catalog/pipelines/flows/nope/edit',
      12,
      false,
    )
    expect(wrapper.text()).toContain('flow nope not found')
  })

  it('is reached from the flow list and the flow page by an author', async () => {
    const list = await open('/catalog/pipelines/flows', 12, false)
    expect(
      list.wrapper.find('a[href="/catalog/pipelines/flows/new"]').text(),
    ).toBe('New flow')
    cleanup?.()
    const detail = await open('/catalog/pipelines/flows/content', 12, false)
    expect(detail.wrapper.find('a[href$="/content/edit"]').text()).toBe(
      'Edit flow',
    )
    cleanup?.()
    signInAs(['pipeline-viewer'])
    const viewer = await open('/catalog/pipelines/flows/content', 12, false)
    expect(viewer.wrapper.find('a[href$="/edit"]').exists()).toBe(false)
    expect(viewer.wrapper.text()).toContain('Only authors change flows')
  })
})

describe('the view in the address', () => {
  it('opens the panel, the step and the tab a link names', async () => {
    const code = await open(`${edit}?panel=code`, 12, false)
    expect(code.wrapper.find('[data-testid="yaml-editor"]').exists()).toBe(true)
    code.cleanup()
    const node = await open(`${edit}?sel=step:fetch&panel=node`, 12, false)
    expect(node.wrapper.find('[data-testid="node-details"]').exists()).toBe(
      true,
    )
    expect(nameOfStep(node.wrapper)).toBe('Download all pages')
    node.cleanup()
    const runs = await open(`${edit}?view=executions`, 12, false)
    expect(runs.wrapper.find('[data-testid="executions"]').exists()).toBe(true)
  })

  it('writes the panel and the selected step, and Back closes the panel', async () => {
    const { wrapper, router } = await open(edit, 12, false)
    await selectStep(wrapper, 'fetch')
    expect(router.currentRoute.value.query).toEqual({
      sel: 'step:fetch',
      panel: 'node',
    })
    await wrapper.find('[data-testid="ndv-close"]').trigger('click')
    await settle(4)
    expect(router.currentRoute.value.query).toEqual({ sel: 'step:fetch' })
    await openCode(wrapper)
    expect(router.currentRoute.value.query.panel).toBe('code')
    router.go(-1)
    await settle(6)
    expect(wrapper.find('[data-testid="yaml-editor"]').exists()).toBe(false)
  })

  it('keeps the step a link names when a run loads, and shows the failed one otherwise', async () => {
    const failedWrite = '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07'
    const other = '0193a4d0-0000-7000-8000-000000000002'
    const { router } = await open(
      `${edit}?run=${failedWrite}&sel=step:fetch`,
      16,
      false,
    )
    expect(router.currentRoute.value.query).toEqual({
      run: failedWrite,
      sel: 'step:fetch',
    })
    await router.push({ query: { run: other, sel: 'step:geometry' } })
    await settle(12)
    await router.push({ query: { run: failedWrite, sel: 'step:fetch' } })
    await settle(12)
    router.go(-1)
    await settle(12)
    expect(router.currentRoute.value.query).toEqual({
      run: other,
      sel: 'step:geometry',
    })
    router.go(1)
    await settle(12)
    expect(router.currentRoute.value.query).toEqual({
      run: failedWrite,
      sel: 'step:fetch',
    })
    await router.push({ query: { run: failedWrite } })
    await settle(12)
    expect(router.currentRoute.value.query).toEqual({ run: failedWrite })
  })

  it('highlights the step of the run a link names, until the canvas is deselected', async () => {
    const failedWrite = '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07'
    const { wrapper, router } = await open(
      `${edit}?run=${failedWrite}`,
      16,
      false,
    )
    const node = () =>
      wrapper
        .find('[data-testid="pane-canvas"] .vue-flow__node[data-id="write"]')
        .find('.flow-node')
    expect(node().classes()).toContain('is-selected')
    expect(router.currentRoute.value.query).toEqual({ run: failedWrite })
    wrapper
      .findComponent(VueFlow)
      .vm.$emit('paneClick', new MouseEvent('click'))
    await settle(6)
    expect(node().classes()).not.toContain('is-selected')
    expect(router.currentRoute.value.query).toEqual({ run: failedWrite })
  })

  it('has no revisions panel on a flow that is not stored yet', async () => {
    const { wrapper } = await open(
      '/catalog/pipelines/flows/new?panel=revisions',
      12,
      false,
    )
    expect(wrapper.find('[data-testid="modal-panel"]').exists()).toBe(false)
    expect(requestsTo('GET', /\/revisions/)).toHaveLength(0)
  })

  it('keeps the changes and the problems out of the address', async () => {
    const { wrapper, router } = await open(edit, 12, false)
    await chooseFromMenu(wrapper, 'problems')
    expect(panelOf(wrapper).text()).toContain('Problems')
    expect(router.currentRoute.value.query).toEqual({})
    const linked = await open(`${edit}?panel=changes`, 12, false)
    expect(linked.wrapper.find('[data-testid="modal-panel"]').exists()).toBe(
      false,
    )
  })

  it('keeps the forms that ask out of the address', async () => {
    const { wrapper, router } = await open(edit, 12, false)
    await chooseFromMenu(wrapper, 'settings')
    expect(panelOf(wrapper).text()).toContain('Flow settings')
    expect(router.currentRoute.value.query).toEqual({})
    const linked = await open(`${edit}?panel=settings`, 12, false)
    expect(linked.wrapper.find('[role="dialog"]').exists()).toBe(false)
  })
})

describe('the code and the modals', () => {
  it('keeps the edit when the code is shown and hidden', async () => {
    const { wrapper } = await open(edit, 12, false)
    await connectAfter(wrapper, 'tiles', 'write')
    await openCode(wrapper)
    expect(yamlText(wrapper)).toContain('after: [tiles]')
    await button(panelOf(wrapper), 'Close').trigger('click')
    await settle(3)
    expect(wrapper.find('[data-testid="dirty"]').exists()).toBe(true)
  })

  it('opens a step in its details, and the code in a modal of its own', async () => {
    const { wrapper } = await open(edit, 12, false)
    await selectStep(wrapper, 'fetch')
    expect(wrapper.find('[data-testid="node-details"]').exists()).toBe(true)
    expect(nameOfStep(wrapper)).toBe('Download all pages')
    await wrapper.find('[data-testid="ndv-close"]').trigger('click')
    await settle(3)
    expect(wrapper.find('[data-testid="node-details"]').exists()).toBe(false)
    await openCode(wrapper)
    expect(wrapper.find('[data-testid="yaml-editor"]').exists()).toBe(true)
  })

  it('opens Flow settings in a modal', async () => {
    const { wrapper } = await open(edit, 12, false)
    await chooseFromMenu(wrapper, 'settings')
    expect(panelOf(wrapper).text()).toContain('Flow settings')
    expect(panelOf(wrapper).text()).toContain('Concurrency')
  })
})

describe('one document behind the canvas, the panel and the code', () => {
  it('writes an edit of the canvas into the YAML', async () => {
    const { wrapper } = await open()
    await connectAfter(wrapper, 'tiles', 'write')
    expect(yamlText(wrapper)).toContain('after: [tiles]')
    expect(wrapper.find('[data-testid="dirty"]').exists()).toBe(true)
  })

  it('draws an edit of the YAML on the canvas', async () => {
    const { wrapper } = await open()
    const next = `${yamlText(wrapper)}  - id: report
    kind: builtin
    uses: probe.http
    with: {url: "\${distribution.accessURL}"}
`
    setYaml(wrapper, next)
    await settle(6)
    expect(canvasNodes(wrapper).map((node) => node.id)).toContain('report')
    expect(wrapper.find('[data-testid="dirty"]').exists()).toBe(true)
  })

  it('writes an edit of the step panel into the YAML and the canvas', async () => {
    const { wrapper } = await open()
    await selectStep(wrapper, 'fetch')
    expect(nameOfStep(wrapper)).toBe('Download all pages')
    await type(panelOf(wrapper) as unknown as Scope, 'Name', 'Crawl it')
    await settle(3)
    expect(wrapper.find('.vue-flow__node[data-id="fetch"]').text()).toContain(
      'Crawl it',
    )
    await openCode(wrapper)
    expect(yamlText(wrapper)).toMatch(/id: fetch\n\s+name: Crawl it/)
  })

  it('keeps Advanced shut until the step uses it, and open for a finally step', async () => {
    const { wrapper } = await open(edit, 12, false)
    await selectStep(wrapper, 'fetch')
    const advanced = () => panelOf(wrapper).find('[data-section="advanced"]')
    const toggle = () => advanced().get('button[aria-expanded]')
    expect(toggle().attributes('aria-expanded')).toBe('false')
    await selectStep(wrapper, 'write')
    expect(toggle().attributes('aria-expanded')).toBe('true')
    expect(advanced().get('[role="region"]').text()).toContain('Finally step')
  })

  it('keeps the last readable graph while the YAML has a syntax error', async () => {
    const { wrapper } = await open()
    const good = yamlText(wrapper)
    setYaml(wrapper, `${good}\n  bad: [unclosed`)
    await settle(4)
    const broken = wrapper.find('[data-testid="broken"]')
    expect(broken.text()).toContain('The YAML has a syntax error')
    expect(canvasNodes(wrapper)).toHaveLength(5)
    const nodes = wrapper.findComponent(VueFlow).props() as {
      nodes: { draggable: boolean }[]
    }
    expect(nodes.nodes.every((node) => !node.draggable)).toBe(true)
    const marked: number[] = []
    forEachDiagnostic(editorOf(wrapper).state, (_diagnostic, from) =>
      marked.push(editorOf(wrapper).state.doc.lineAt(from).number),
    )
    expect(marked.length).toBeGreaterThan(0)
    setYaml(wrapper, good)
    await settle(4)
    expect(wrapper.find('[data-testid="broken"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="dirty"]').exists()).toBe(false)
  })

  it('selecting a problem opens the code at its line, and the node says it has one', async () => {
    const { wrapper } = await open()
    setYaml(
      wrapper,
      yamlText(wrapper).replace(
        'uses: write.enhancement',
        'uses: write.nothing',
      ),
    )
    await new Promise((resolve) => setTimeout(resolve, 700))
    await settle(6)
    expect(
      wrapper
        .find('.vue-flow__node[data-id="write"] [data-testid="node-problems"]')
        .exists(),
    ).toBe(true)
    await wrapper.find('[data-testid="problems-button"]').trigger('click')
    await settle(3)
    const entry = wrapper
      .findAll('[aria-labelledby="problems-heading"] li button')
      .find((item) => item.text().includes('unknown step type'))
    expect(entry).toBeDefined()
    await entry!.trigger('click')
    await settle(4)
    const view = editorOf(wrapper)
    const line = view.state.doc.lineAt(view.state.selection.main.head)
    expect(line.text).toContain('uses: write.nothing')
  })
})

describe('positions of the nodes', () => {
  it('writes a moved node into the document, and saves it with the revision', async () => {
    const { wrapper } = await open()
    expect(yamlText(wrapper)).not.toContain('layout:')
    await moveNode(wrapper, 'geometry', 640, 200)
    expect(wrapper.find('[data-testid="dirty"]').exists()).toBe(true)
    const text = yamlText(wrapper)
    expect(text).toContain('\nlayout:\n  trigger: {x: ')
    expect(text).toContain('\n  nodes:\n    ')
    expect(text).toContain('    geometry: {x: 640, y: 200}')
    for (const id of ['fetch', 'tiles', 'write'])
      expect(text).toContain(`    ${id}: {x: `)
    await store(wrapper, 'Move geometry')
    const post = requestsTo('POST', '/orchestrator/flows/content/revisions')[0]!
    expect((post.body as { content: string }).content).toBe(text)
    expect(wrapper.find('[data-testid="dirty"]').exists()).toBe(false)
  })

  it('draws the node where the saved layout says on the next visit', async () => {
    const { wrapper } = await open()
    await moveNode(wrapper, 'geometry', 640, 200)
    await store(wrapper, 'Move geometry')
    cleanup?.()
    const again = await open(edit, 12, false)
    const nodes = again.wrapper.findComponent(VueFlow).props() as {
      nodes: { id: string; position: { x: number; y: number } }[]
    }
    expect(
      nodes.nodes.find((node) => node.id === 'geometry')!.position,
    ).toEqual({ x: 640, y: 200 })
  })

  it('shows no layout for a flow nobody moved', async () => {
    const { wrapper } = await open()
    expect(yamlText(wrapper)).not.toContain('layout')
  })

  it('arranges the nodes again and writes every position', async () => {
    const { wrapper } = await open()
    await wrapper.find('[data-testid="auto-arrange"]').trigger('click')
    await vi.waitFor(() => expect(yamlText(wrapper)).toContain('layout:'))
    for (const id of ['fetch', 'geometry', 'tiles', 'write'])
      expect(yamlText(wrapper)).toContain(`    ${id}: {x: `)
  })

  it('gives a step added with the plus a position', async () => {
    const { wrapper } = await open()
    await button(wrapper, 'Add a step after fetch').trigger('click')
    await settle(3)
    const entry = wrapper
      .find('[data-testid="nodes-panel"]')
      .findAll('button[data-entry]')
      .find((item) => item.attributes('data-entry')?.endsWith(':probe.http'))!
    await entry.trigger('click')
    await settle(4)
    await openCode(wrapper)
    expect(yamlText(wrapper)).toMatch(/- id: probe-http[\s\S]*after: \[fetch\]/)
    expect(yamlText(wrapper)).toContain('    probe-http: {x: ')
  })
})

describe('the script of a step', () => {
  const sourceOf = (wrapper: VueWrapper) =>
    EditorView.findFromDOM(
      panelOf(wrapper).find('[data-section="script"] .cm-editor')
        .element as HTMLElement,
    )!

  it('opens beside the settings of a script step, and only there', async () => {
    const { wrapper } = await open(edit, 12, false)
    await selectStep(wrapper, 'fetch')
    expect(panelOf(wrapper).find('[data-section="script"]').exists()).toBe(
      false,
    )
    expect(panelOf(wrapper).find('#ndv-params-tab-script').exists()).toBe(false)
    await selectStep(wrapper, 'geometry')
    await openScriptTab(wrapper)
    const section = panelOf(wrapper).find('[data-section="script"]')
    expect(section.text()).toContain('content.geometry')
    expect(sourceOf(wrapper).state.doc.toString()).toContain('opendatahub_flow')
  })

  it('saves a new script revision without touching the flow', async () => {
    const { wrapper } = await open(edit, 12, false)
    await selectStep(wrapper, 'geometry')
    await openScriptTab(wrapper)
    const view = sourceOf(wrapper)
    const text = view.state.doc.toString()
    view.dispatch({ changes: { from: text.length, insert: '# more\n' } })
    await settle(3)
    const section = panelOf(wrapper).find('[data-section="script"]')
    expect(section.find('[data-testid="script-dirty"]').exists()).toBe(true)
    await type(
      section.find('form') as unknown as Scope,
      'What changed in the script',
      'Say more',
    )
    await section.find('form').trigger('submit')
    await settle(10)
    const post = requestsTo(
      'POST',
      '/orchestrator/scripts/content.geometry/revisions',
    )[0]!
    expect(post.body).toMatchObject({
      language: 'python',
      message: 'Say more',
      activate: false,
    })
    expect((post.body as { content: string }).content).toBe(`${text}# more\n`)
    expect(section.find('[data-testid="script-notice"]').text()).toContain(
      'not active yet',
    )
    expect(wrapper.find('[data-testid="dirty"]').exists()).toBe(false)
  })

  it('does not offer to save a script to a viewer', async () => {
    signInAs(['pipeline-viewer'])
    const { wrapper } = await open(edit, 12, false)
    await selectStep(wrapper, 'geometry')
    await openScriptTab(wrapper)
    const section = panelOf(wrapper).find('[data-section="script"]')
    expect(
      section.find('form[aria-label="Save a script revision"]').exists(),
    ).toBe(false)
    expect(section.find('.cm-content').attributes('aria-readonly')).toBe('true')
  })
})

describe('the trigger panel', () => {
  it('summarises when the flow runs on the first node', async () => {
    const { wrapper } = await open(edit, 12, false)
    const node = wrapper.find('.vue-flow__node[data-id="@trigger"]')
    expect(node.text()).toContain('Every distribution (Content)')
    expect(node.text()).toMatch(/and \d+ more/)
  })

  it('lists the bindings of the flow and says they apply at once', async () => {
    const { wrapper } = await openTrigger()
    const panel = panelOf(wrapper)
    expect(panel.find('h2').text()).toBe('When it runs')
    expect(panel.find('[data-testid="trigger-note"]').text()).toContain(
      'not part of the flow',
    )
    expect(panel.find('[data-testid="trigger-note"]').text()).toContain(
      'immediately',
    )
    expect(panel.text()).toContain('Every distribution (Content)')
    expect(panel.text()).toContain('museums.pois · own schedule')
  })

  it('edits a binding at once, without storing the flow', async () => {
    const { wrapper } = await openTrigger()
    const panel = panelOf(wrapper)
    await button(panel, 'Edit binding Every distribution (Content)').trigger(
      'click',
    )
    await settle(8)
    const form = panel.find('form[aria-label="Edit binding"]')
    expect(form.exists()).toBe(true)
    await type(form as unknown as Scope, 'Schedule', 'manual')
    await form.trigger('submit')
    await settle(10)
    const put = requestsTo(
      'PUT',
      '/orchestrator/bindings/rule.content.opendatahub-content.any',
    )[0]!
    expect(put.body).toMatchObject({ schedule: null, flow: 'content' })
    expect(panel.find('[data-testid="trigger-notice"]').text()).toContain(
      'It applies now',
    )
    expect(requestsTo('POST', /revisions$/)).toHaveLength(0)
    expect(wrapper.find('[data-testid="dirty"]').exists()).toBe(false)
  })

  it('adds a schedule of its own for one distribution', async () => {
    const { wrapper } = await openTrigger()
    const panel = panelOf(wrapper)
    await panel.find('[data-testid="add-binding"]').trigger('click')
    await settle(8)
    const form = panel.find('form[aria-label="New binding"]')
    await type(form as unknown as Scope, 'Applies to', 'distribution')
    await type(
      form as unknown as Scope,
      'Distribution',
      'activities-and-pois.pois',
    )
    await form.trigger('submit')
    await settle(10)
    const post = requestsTo('POST', '/orchestrator/bindings')[0]!
    expect(post.body).toMatchObject({
      scope: 'distribution',
      flow: 'content',
      distributionId: 'activities-and-pois.pois',
    })
    expect(panel.find('[data-testid="trigger-notice"]').exists()).toBe(true)
  })

  it('deletes a binding after asking', async () => {
    const { wrapper } = await openTrigger()
    const panel = panelOf(wrapper)
    await button(panel, 'Edit binding museums.pois · own schedule').trigger(
      'click',
    )
    await settle(8)
    await button(panel, 'Delete binding').trigger('click')
    await settle(2)
    expect(requestsTo('DELETE', /bindings/)).toHaveLength(0)
    await button(
      panel.find('[role="group"]') as unknown as Scope,
      'Delete',
    ).trigger('click')
    await settle(8)
    expect(
      requestsTo(
        'DELETE',
        '/orchestrator/bindings/distribution.content.museums.pois',
      ),
    ).toHaveLength(1)
    expect(panel.find('[data-testid="trigger-notice"]').text()).toContain(
      'Deleted the binding',
    )
  })

  it('only lets an author add and change bindings', async () => {
    signInAs(['pipeline-viewer'])
    const { wrapper } = await openTrigger()
    const panel = panelOf(wrapper)
    expect(panel.find('[data-testid="add-binding"]').exists()).toBe(false)
    expect(hasButton(panel, 'View binding')).toBe(true)
  })
})

describe('storing a revision', () => {
  it('sends the YAML with the revision it started from', async () => {
    const { wrapper } = await open()
    await connectAfter(wrapper, 'tiles', 'write')
    const next = yamlText(wrapper)
    await store(wrapper)
    const post = requestsTo('POST', '/orchestrator/flows/content/revisions')[0]!
    expect(post.body).toEqual({
      content: next,
      message: 'Skip tiles',
      baseRevision: 8,
      activate: false,
    })
    expect(wrapper.find('[data-testid="notice"]').text()).toBe(
      'Stored revision 9. It is not active yet.',
    )
    expect(base(wrapper)).toBe('From revision 9')
    expect(wrapper.find('[data-testid="dirty"]').exists()).toBe(false)
    const toggle = wrapper.find('[data-testid="activate-toggle"]')
    expect(toggle.attributes('aria-checked')).toBe('false')
    expect(toggle.attributes('disabled')).toBeUndefined()
    expect(toggleTitle(wrapper)).toBe('Activate revision 9')
  })

  it('needs a message and something to store', async () => {
    const { wrapper } = await open()
    expect(
      wrapper.find('[data-testid="save-button"]').attributes('disabled'),
    ).toBeDefined()
    await connectAfter(wrapper, 'tiles', 'write')
    await wrapper.find('[data-testid="save-button"]').trigger('click')
    await saveDialog().find('form').trigger('submit')
    await settle(2)
    expect(saveDialog().text()).toContain('Say why it changed.')
    expect(requestsTo('POST', /revisions$/)).toHaveLength(0)
  })

  it('maps the problems of a refused revision onto the canvas and the problems list', async () => {
    server.use(
      http.post('*/orchestrator/flows/validate', () =>
        HttpResponse.json({ valid: true, problems: [] }),
      ),
    )
    const { wrapper } = await open()
    setYaml(
      wrapper,
      yamlText(wrapper).replace(
        'uses: write.enhancement',
        'uses: write.nothing',
      ),
    )
    await settle(3)
    await store(wrapper)
    const failure = wrapper.find('[data-testid="failure"]')
    expect(failure.text()).toContain('The flow was not stored')
    expect(wrapper.find('[data-testid="dirty"]').exists()).toBe(true)
    expect(wrapper.find('.cm-lint-marker-error').exists()).toBe(true)
    await wrapper.find('[data-testid="problems-button"]').trigger('click')
    await settle(3)
    expect(
      wrapper.find('[aria-labelledby="problems-heading"]').text(),
    ).toContain('unknown step type write.nothing')
    expect(
      wrapper
        .find('.vue-flow__node[data-id="write"] [data-testid="node-problems"]')
        .exists(),
    ).toBe(true)
  })

  it('creates a flow that does not exist yet, named in the dialog', async () => {
    const { wrapper, router } = await open('/catalog/pipelines/flows/new')
    expect(wrapper.find('h1').text()).toBe('New flow')
    expect(yamlText(wrapper)).toContain('name: my-flow')
    const tabs = wrapper
      .find('[role="tablist"][aria-label="Flow views"]')
      .findAll('[role="tab"]')
    expect(tabs.map((tab) => tab.text())).toEqual(['Editor'])
    await store(wrapper, 'First version', 'Bad Name')
    expect(saveDialog().text()).toContain('lower-case words joined by hyphens')
    expect(requestsTo('POST', /revisions$/)).toHaveLength(0)
    await type(saveDialog() as unknown as Scope, 'Flow name', 'labels')
    await saveDialog().find('form').trigger('submit')
    await settle(10)
    const post = requestsTo('POST', '/orchestrator/flows/labels/revisions')[0]!
    expect(post.body).not.toHaveProperty('baseRevision')
    expect((post.body as { content: string }).content).toContain('name: labels')
    expect(router.currentRoute.value.path).toBe(
      '/catalog/pipelines/flows/labels/edit',
    )
  })

  it('shows the changes against the revision it started from', async () => {
    const { wrapper } = await open()
    await connectAfter(wrapper, 'tiles', 'write')
    await wrapper.find('[data-testid="dirty"]').trigger('click')
    await settle(6)
    expect(panelOf(wrapper).text()).toContain('Your changes')
    expect(wrapper.find('[data-test="diff-pane"]').exists()).toBe(true)
    await button(panelOf(wrapper), 'Discard changes').trigger('click')
    await settle(3)
    expect(wrapper.find('[data-testid="dirty"]').exists()).toBe(false)
  })
})

describe('a stale base', () => {
  async function someoneElseStored(content: string) {
    const response = await fetch(
      'http://localhost/orchestrator/flows/content/revisions',
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer human-local-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content,
          message: 'Someone else',
          baseRevision: 8,
          activate: false,
        }),
      },
    )
    expect(response.status).toBe(201)
  }

  it('reloads and reapplies the edits onto the newer revision', async () => {
    const { wrapper } = await open()
    const mine = yamlText(wrapper).replace(
      'description: Crawl a content API endpoint, extract record geometry and schema, write the content slice.',
      'description: Mine.',
    )
    const theirs = yamlText(wrapper).replace('default: 200', 'default: 250')
    setYaml(wrapper, mine)
    await settle(3)
    await someoneElseStored(theirs)
    await store(wrapper)

    const stale = wrapper.find('[data-testid="stale"]')
    expect(stale.text()).toContain('Revision 9 was stored by alice')
    await stale.find('[data-testid="reapply"]').trigger('click')
    await settle(4)
    const merged = yamlText(wrapper)
    expect(merged).toContain('description: Mine.')
    expect(merged).toContain('default: 250')
    expect(base(wrapper)).toContain('From revision 9')
    expect(wrapper.find('[data-testid="notice"]').text()).toContain(
      'reapplied on revision 9',
    )

    await store(wrapper, 'Both')
    const posts = requestsTo('POST', '/orchestrator/flows/content/revisions')
    expect(posts.at(-1)!.body).toMatchObject({
      baseRevision: 9,
      content: merged,
    })
    expect(wrapper.find('[data-testid="stale"]').exists()).toBe(false)
  })

  it('keeps the whole text when the edits touch the same lines', async () => {
    const { wrapper } = await open()
    const line =
      'description: Crawl a content API endpoint, extract record geometry and schema, write the content slice.'
    const mine = yamlText(wrapper).replace(line, 'description: Mine.')
    setYaml(wrapper, mine)
    await settle(3)
    await someoneElseStored(
      yamlText(wrapper).replace('description: Mine.', 'description: Theirs.'),
    )
    await store(wrapper)
    await wrapper.find('[data-testid="reapply"]').trigger('click')
    await settle(4)
    expect(yamlText(wrapper)).toContain('description: Mine.')
    expect(wrapper.find('[data-testid="notice"]').text()).toContain(
      'touch the same lines',
    )
    expect(base(wrapper)).toContain('From revision 9')
  })

  it('takes the newer revision when asked to', async () => {
    const { wrapper } = await open()
    setYaml(wrapper, `${yamlText(wrapper)}# mine\n`)
    await settle(3)
    await someoneElseStored(yamlText(wrapper).replace('# mine\n', '# theirs\n'))
    await store(wrapper)
    await wrapper.find('[data-testid="take-newer"]').trigger('click')
    await settle(4)
    expect(yamlText(wrapper)).toContain('# theirs')
    expect(wrapper.find('[data-testid="dirty"]').exists()).toBe(false)
  })
})

describe('activation and rollback', () => {
  const dialogOf = (wrapper: VueWrapper) => {
    void wrapper
    return openDialog()
  }

  it('activates the stored newest revision', async () => {
    const { wrapper } = await open()
    await wrapper.find('[data-testid="activate-toggle"]').trigger('click')
    await settle(3)
    expect(dialogOf(wrapper).text()).toContain('Activate revision 8 of content')
    await type(dialogOf(wrapper) as unknown as Scope, 'Why', 'Ship it')
    await dialogOf(wrapper).find('form').trigger('submit')
    await settle(8)
    expect(
      requestsTo('POST', '/orchestrator/flows/content/activate')[0]!.body,
    ).toEqual({
      revision: 8,
      message: 'Ship it',
      force: false,
    })
    expect(dialogOf(wrapper).text()).toContain(
      'Revision 8 of content is active',
    )
    expect(base(wrapper)).toBe('From revision 8')
  })

  describe('deactivating', () => {
    const deactivateDialog = (wrapper: VueWrapper) => {
      void wrapper
      return openDialog()
    }

    it('says what stops, asks why and leaves the flow inactive', async () => {
      const { wrapper } = await open()
      expect(wrapper.find('[data-testid="active-badge"]').text()).toContain(
        'Active is revision 7',
      )
      await wrapper.find('[data-testid="deactivate-button"]').trigger('click')
      await settle(3)
      const dialog = deactivateDialog(wrapper)
      expect(dialog.find('h2').text()).toBe('Deactivate content?')
      const stops = dialog.find('[data-testid="what-stops"]').text()
      expect(stops).toContain('Scheduled runs')
      expect(stops).toContain("Runs that start after another flow's run")
      expect(stops).toContain('Runs started by hand, and retries')
      expect(stops).toContain('Runs already queued or running finish')
      expect(stops).not.toMatch(/binding scope|override|slice/i)
      await type(dialog as unknown as Scope, 'Why', 'Source moving')
      await dialog.find('form').trigger('submit')
      await settle(8)
      expect(
        requestsTo('POST', '/orchestrator/flows/content/deactivate')[0]!.body,
      ).toEqual({ message: 'Source moving' })
      expect(dialog.text()).toContain('content is inactive')
      expect(wrapper.find('[data-testid="active-badge"]').text()).toBe(
        'Inactive: nothing runs',
      )
      expect(wrapper.find('[data-testid="deactivate-button"]').exists()).toBe(
        false,
      )
      const toggle = wrapper.find('[data-testid="activate-toggle"]')
      expect(toggle.attributes('aria-checked')).toBe('false')
      expect(toggleTitle(wrapper)).toBe('Activate revision 8')
    })

    it('turns the switch off with the same question, and on again with an activation', async () => {
      const { wrapper } = await open()
      const toggle = () => wrapper.find('[data-testid="activate-toggle"]')
      await toggle().trigger('click')
      await settle(3)
      await type(dialogOf(wrapper) as unknown as Scope, 'Why', 'Ship it')
      await dialogOf(wrapper).find('form').trigger('submit')
      await settle(8)
      expect(toggle().attributes('aria-checked')).toBe('true')
      await closeOpenDialog()
      expect(toggleTitle(wrapper)).toBe('Deactivate this flow')
      expect(wrapper.find('[data-testid="deactivate-button"]').exists()).toBe(
        false,
      )
      await toggle().trigger('click')
      await settle(3)
      expect(deactivateDialog(wrapper).find('h2').text()).toBe(
        'Deactivate content?',
      )
      await type(deactivateDialog(wrapper) as unknown as Scope, 'Why', 'Off')
      await deactivateDialog(wrapper).find('form').trigger('submit')
      await settle(8)
      expect(toggle().attributes('aria-checked')).toBe('false')
      await closeOpenDialog()

      await toggle().trigger('click')
      await settle(3)
      await type(dialogOf(wrapper) as unknown as Scope, 'Why', 'On again')
      await dialogOf(wrapper).find('form').trigger('submit')
      await settle(8)
      expect(toggle().attributes('aria-checked')).toBe('true')
      expect(
        requestsTo('POST', '/orchestrator/flows/content/activate'),
      ).toHaveLength(2)
    })

    it('shows what the engine refused and keeps the flow active', async () => {
      server.use(
        http.post('*/orchestrator/flows/:flow/deactivate', () =>
          problemDocument(
            403,
            'forbidden',
            'this needs the role pipeline-author',
          ),
        ),
      )
      const { wrapper } = await open()
      await wrapper.find('[data-testid="deactivate-button"]').trigger('click')
      await settle(3)
      await type(deactivateDialog(wrapper) as unknown as Scope, 'Why', 'Off')
      await deactivateDialog(wrapper).find('form').trigger('submit')
      await settle(8)
      expect(deactivateDialog(wrapper).find('[role="alert"]').text()).toContain(
        'pipeline-author',
      )
      expect(wrapper.find('[data-testid="active-badge"]').text()).toContain(
        'Active is revision 7',
      )
    })

    it('is for authors only', async () => {
      signInAs(['pipeline-viewer'])
      const { wrapper } = await open()
      expect(wrapper.find('[data-testid="deactivate-button"]').exists()).toBe(
        false,
      )
      expect(
        wrapper.find('[data-testid="activate-toggle"]').attributes('disabled'),
      ).toBeDefined()
    })
  })

  it('rolls back to an earlier revision as it was stored, without creating another', async () => {
    const { wrapper } = await open()
    await openRevisions(wrapper)
    await button(wrapper, 'Activate revision 6').trigger('click')
    await settle(3)
    // A native modal panel would leave the dialog behind it unreachable.
    expect(wrapper.find('[data-testid="modal-panel"]').exists()).toBe(false)
    const dialog = dialogOf(wrapper)
    expect(dialog.text()).toContain('Roll content back to revision 6')
    expect(dialog.find('[data-testid="script-note"]').text()).toContain(
      "binding's pin",
    )
    expect(dialog.find('[data-testid="relocking"]').exists()).toBe(false)
    await type(dialog as unknown as Scope, 'Why', 'r7 drops tracks')
    await dialog.find('form').trigger('submit')
    await settle(8)
    expect(dialog.text()).toContain('Revision 6 of content is active')
    expect(dialog.find('[data-testid="relocked"]').exists()).toBe(false)
    await openRevisions(wrapper)
    expect(document.querySelector('[data-revision="9"]')).toBeNull()
    expect(
      document.querySelector('[data-revision="6"]')?.closest('tr')?.textContent,
    ).toContain('Active')
  })

  it('lists the bindings a revision would invalidate and forces on a second go', async () => {
    let calls = 0
    server.use(
      http.post('*/orchestrator/flows/:flow/activate', async ({ request }) => {
        calls++
        const body = (await request.json()) as { force: boolean }
        if (!body.force)
          return problemDocument(
            422,
            'invalid-bindings',
            '1 binding would become invalid',
            {
              problems: [
                {
                  path: 'rule.content.opendatahub-content.static',
                  message: 'param pageSize is not declared by revision 6',
                },
              ],
            },
          )
        return HttpResponse.json({
          name: 'content',
          target: 'distribution',
          activeRevision: 6,
          latestRevision: 8,
          paused: false,
          updatedAt: '2026-11-22T11:00:00Z',
          updatedBy: 'alice',
        })
      }),
    )
    const { wrapper } = await open()
    await openRevisions(wrapper)
    await button(wrapper, 'Activate revision 6').trigger('click')
    await settle(3)
    await type(dialogOf(wrapper) as unknown as Scope, 'Why', 'Roll back')
    await dialogOf(wrapper).find('form').trigger('submit')
    await settle(6)
    const blocked = dialogOf(wrapper).find('[data-testid="invalid-bindings"]')
    expect(blocked.text()).toContain('1 binding invalid')
    expect(blocked.text()).toContain('param pageSize is not declared')
    expect(button(dialogOf(wrapper), 'Activate anyway')).toBeDefined()
    await dialogOf(wrapper).find('form').trigger('submit')
    await settle(6)
    expect(calls).toBe(2)
    const bodies = requestsTo(
      'POST',
      '/orchestrator/flows/content/activate',
    ).map((item) => (item.body as { force: boolean }).force)
    expect(bodies).toEqual([false, true])
    expect(dialogOf(wrapper).text()).toContain(
      'Revision 6 of content is active',
    )
  })

  it('compares two revisions side by side and lists no lock changes', async () => {
    const { wrapper } = await open()
    await openRevisions(wrapper)
    await button(wrapper, 'Compare revision 8').trigger('click')
    await settle(8)
    expect(wrapper.find('[data-test="diff-pane"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="lock-changes"]').exists()).toBe(false)
  })

  it('loads an older revision in the editor as an unsaved change', async () => {
    const { wrapper } = await open()
    await openRevisions(wrapper)
    await button(wrapper, 'Load in editor, revision 6').trigger('click')
    await settle(6)
    expect(yamlText(wrapper)).toContain('default: 100')
    expect(base(wrapper)).toContain('From revision 8')
    expect(wrapper.find('[data-testid="dirty"]').exists()).toBe(true)
  })
})

describe('role gating', () => {
  it.each([['pipeline-viewer'], ['pipeline-operator']] as [Role][])(
    'shows the canvas and the code read-only to %s',
    async (role) => {
      signInAs([role])
      const { wrapper } = await open()
      expect(wrapper.find('[data-testid="read-only"]').text()).toContain(
        'pipeline-author',
      )
      expect(yamlText(wrapper)).toContain('name: content')
      expect(wrapper.find('.cm-content').attributes('aria-readonly')).toBe(
        'true',
      )
      expect(wrapper.find('[data-testid="save-button"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="test-flow-button"]').exists()).toBe(
        false,
      )
      expect(wrapper.find('[data-testid="open-picker"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="auto-arrange"]').exists()).toBe(false)
      expect(
        wrapper.find('[data-testid="activate-toggle"]').attributes('disabled'),
      ).toBeDefined()
      await selectStep(wrapper, 'fetch')
      expect(panelOf(wrapper).find('fieldset').attributes()).toHaveProperty(
        'disabled',
      )
      await moveNode(wrapper, 'fetch', 500, 40)
      expect(wrapper.find('[data-testid="dirty"]').exists()).toBe(false)
      await openRevisions(wrapper)
      expect(hasButton(wrapper, 'Load in editor')).toBe(false)
      expect(hasButton(wrapper, 'Compare')).toBe(true)
    },
  )

  it('lets an author edit, save, test and activate', async () => {
    signInAs(['pipeline-author'])
    const { wrapper } = await open()
    expect(wrapper.find('[data-testid="read-only"]').exists()).toBe(false)
    expect(wrapper.find('.cm-content').attributes('aria-readonly')).toBe(
      'false',
    )
    expect(wrapper.find('[data-testid="save-button"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="test-flow-button"]').exists()).toBe(true)
    expect(
      wrapper.find('[data-testid="activate-toggle"]').attributes('disabled'),
    ).toBeUndefined()
  })

  it('refuses a new flow to someone who is not an author', async () => {
    signInAs(['pipeline-operator'])
    const { wrapper, router } = await open(
      '/catalog/pipelines/flows/new',
      12,
      false,
    )
    expect(router.currentRoute.value.path).toBe('/catalog/pipelines/flows/new')
    expect(wrapper.text()).toContain('pipeline-author')
    expect(wrapper.find('[data-testid="save-button"]').exists()).toBe(false)
  })
})

describe('runs on the canvas', () => {
  const failedWrite = '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07'

  async function debug(wrapper: VueWrapper, id = failedWrite) {
    await openExecutions(wrapper)
    await wrapper.find(`[data-run="${id}"] button`).trigger('click')
    await settle(12)
    await wrapper.find('[data-testid="debug-in-editor"]').trigger('click')
    await settle(12)
  }

  const statusOf = (wrapper: VueWrapper, id: string, scope = '') =>
    wrapper
      .find(`${scope} .vue-flow__node[data-id="${id}"] .flow-node`)
      .attributes('data-status')

  it('has no runs dock under the canvas', async () => {
    const { wrapper } = await open(edit, 12, false)
    expect(wrapper.find('[data-testid="runs-dock"]').exists()).toBe(false)
  })

  it('lists the runs of the flow on the Executions view', async () => {
    const { wrapper } = await open(edit, 12, false)
    await openExecutions(wrapper)
    const list = wrapper.find('[data-testid="execution-list"]')
    expect(list.findAll('li').length).toBeGreaterThan(3)
    expect(list.text()).toContain('museums.pois')
    expect(list.text()).not.toContain('timeseries.example, timeseries')
  })

  it('paints the selected run on a read-only canvas of the revision it ran', async () => {
    const { wrapper } = await open(edit, 12, false)
    await openExecutions(wrapper)
    await wrapper.find(`[data-run="${failedWrite}"] button`).trigger('click')
    await settle(12)
    const scope = '[data-testid="executions"]'
    expect(statusOf(wrapper, 'write', scope)).toBe('failed')
    expect(statusOf(wrapper, 'fetch', scope)).toBe('succeeded')
    expect(wrapper.find('[data-testid="execution-header"]').text()).toContain(
      'revision 7',
    )
  })

  it('opens the details of a step of the run in read mode', async () => {
    const { wrapper } = await open(edit, 12, false)
    await openExecutions(wrapper)
    await wrapper.find(`[data-run="${failedWrite}"] button`).trigger('click')
    await settle(12)
    const vue = wrapper.findAllComponents(VueFlow).at(-1)!
    vue.vm.$emit('nodeDoubleClick', { node: { id: 'write' } })
    await settle(8)
    const details = wrapper.find('[data-testid="node-details"]')
    expect(details.exists()).toBe(true)
    expect(details.find('[data-testid="test-step"]').exists()).toBe(false)
    expect(details.find('fieldset').attributes()).toHaveProperty('disabled')
    expect(details.text()).toContain('503')
  })

  it('debugs a run in the editor: the run paints the editor canvas', async () => {
    const { wrapper } = await open(edit, 12, false)
    expect(statusOf(wrapper, 'write')).toBeUndefined()
    await debug(wrapper)
    expect(
      wrapper.find('#flow-view-tab-editor').attributes('aria-selected'),
    ).toBe('true')
    for (const [id, status] of [
      ['fetch', 'succeeded'],
      ['geometry', 'succeeded'],
      ['write', 'failed'],
    ])
      expect(statusOf(wrapper, id!, '[data-testid="pane-canvas"]')).toBe(status)
    expect(wrapper.find('[data-testid="run-overlay"]').text()).toContain(
      'Failed',
    )
  })

  it('shows what happened in the debugged run in the details of its step', async () => {
    const { wrapper } = await open(edit, 12, false)
    await debug(wrapper)
    await selectStep(wrapper, 'write')
    await settle(8)
    expect(panelOf(wrapper).text()).toContain('503')
    expect(
      panelOf(wrapper).find('[data-testid="ndv-output"]').text(),
    ).toContain('Failed')
  })

  it('takes the colours away again', async () => {
    const { wrapper } = await open(edit, 12, false)
    await debug(wrapper)
    await wrapper.find('[data-testid="clear-run"]').trigger('click')
    await settle(4)
    expect(wrapper.find('[data-testid="run-overlay"]').exists()).toBe(false)
    expect(
      statusOf(wrapper, 'write', '[data-testid="pane-canvas"]'),
    ).toBeUndefined()
  })
})

describe('test runs', () => {
  const form = (wrapper: VueWrapper) =>
    wrapper.find('form[aria-label="Test run"]')

  async function start(wrapper: VueWrapper) {
    await form(wrapper).trigger('submit')
    await settle(12)
  }

  it('offers the distributions the bindings match, and runs the draft dry', async () => {
    const { wrapper } = await openTest()
    await typeInto(form(wrapper).get('input[role="combobox"]'), 'museums')
    expect(listedRows()).toContain('museums.pois')
    expect(
      button(form(wrapper), 'Start dry run').attributes('disabled'),
    ).toBeDefined()
    expect(form(wrapper).text()).toContain('Choose the distribution')
    await type(
      form(wrapper) as unknown as Scope,
      'Distribution',
      'museums.pois',
    )
    await settle(6)
    expect(form(wrapper).find('[data-testid="binding-note"]').text()).toContain(
      'The bindings run this flow here',
    )
    await start(wrapper)
    await openCode(wrapper)
    const post = requestsTo('POST', '/orchestrator/flow-runs/test')[0]!
    expect(post.body).toEqual({
      flow: 'content',
      content: yamlText(wrapper),
      distributionId: 'museums.pois',
      dryRun: true,
    })
    const result = wrapper.find('[data-testid="test-run-result"]')
    expect(result.exists()).toBe(true)
    expect(result.text()).toContain('Succeeded')
    expect(result.text()).toContain('Dry run')
  })

  it('stops after a chosen step and tells the canvas how each step went', async () => {
    const { wrapper } = await openTest()
    await type(
      form(wrapper) as unknown as Scope,
      'Distribution',
      'museums.pois',
    )
    await type(form(wrapper) as unknown as Scope, 'Stop after step', 'geometry')
    await start(wrapper)
    const post = requestsTo('POST', '/orchestrator/flow-runs/test')[0]!
    expect(post.body).toMatchObject({ untilStep: 'geometry' })
    expect(
      wrapper
        .find('.vue-flow__node[data-id="fetch"] .flow-node')
        .attributes('data-status'),
    ).toBe('succeeded')
    expect(
      wrapper
        .find('.vue-flow__node[data-id="write"] .flow-node')
        .attributes('data-status'),
    ).toBe('skipped')
  })

  it('opens a step of the run in the details with its logs and outputs', async () => {
    const { wrapper } = await openTest()
    await type(
      form(wrapper) as unknown as Scope,
      'Distribution',
      'museums.pois',
    )
    await start(wrapper)
    await selectStep(wrapper, 'geometry')
    await settle(8)
    const details = wrapper.find('[data-testid="node-details"]')
    await details.find('#ndv-out-tab-logs').trigger('click')
    await settle(8)
    expect(details.find('[data-testid="ndv-output"]').text()).toContain(
      'content.geometry started',
    )
    await details.find('#ndv-out-tab-output').trigger('click')
    await settle(8)
    expect(details.find('[data-output="features"]').exists()).toBe(true)
  })

  it('runs a stored revision for real only when asked to', async () => {
    const { wrapper } = await openTest()
    await type(
      form(wrapper) as unknown as Scope,
      'Distribution',
      'museums.pois',
    )
    await button(form(wrapper) as never, 'A stored revision').trigger('click')
    await settle(4)
    const dry = form(wrapper).find('input[type="checkbox"]')
    expect((dry.element as HTMLInputElement).checked).toBe(true)
    await dry.setValue(false)
    expect(form(wrapper).text()).toContain('writes to the catalog')
    await start(wrapper)
    const post = requestsTo('POST', '/orchestrator/flow-runs/test')[0]!
    expect(post.body).toEqual({
      flow: 'content',
      distributionId: 'museums.pois',
      dryRun: false,
    })
  })

  it('forces a dry run for a draft and runs a script draft from the script editor', async () => {
    useScriptDrafts().set('content.geometry', {
      content: 'from opendatahub_flow import step\n# draft\n',
      baseRevision: 4,
    })
    const { wrapper } = await openTest()
    await type(
      form(wrapper) as unknown as Scope,
      'Distribution',
      'museums.pois',
    )
    const choice = form(wrapper).find('[data-script="content.geometry"] select')
    expect(choice.findAll('option').map((option) => option.text())).toEqual(
      expect.arrayContaining([
        'The revision a run uses: the binding pin, else the active one',
        expect.stringContaining('Unsaved draft from the script editor'),
        expect.stringContaining('Revision 3'),
      ]),
    )
    await choice.setValue('draft')
    await button(form(wrapper) as never, 'A stored revision').trigger('click')
    await settle(4)
    const dry = form(wrapper).find('input[type="checkbox"]')
    expect(dry.attributes('disabled')).toBeDefined()
    expect(form(wrapper).text()).toContain('can only run dry')
    await start(wrapper)
    const post = requestsTo('POST', '/orchestrator/flow-runs/test')[0]!
    expect(post.body).toMatchObject({
      scripts: {
        'content.geometry': {
          content: 'from opendatahub_flow import step\n# draft\n',
        },
      },
      dryRun: true,
    })
  })

  it('runs a stored script revision in place of the one a run resolves', async () => {
    const { wrapper } = await openTest()
    await type(
      form(wrapper) as unknown as Scope,
      'Distribution',
      'museums.pois',
    )
    await form(wrapper)
      .find('[data-script="content.geometry"] select')
      .setValue('r2')
    await start(wrapper)
    const post = requestsTo('POST', '/orchestrator/flow-runs/test')[0]!
    expect(post.body).toMatchObject({
      scripts: { 'content.geometry': { revision: 2 } },
    })
  })

  it('shows what the engine refused', async () => {
    server.use(
      http.post('*/orchestrator/flow-runs/test', () =>
        problemDocument(422, 'invalid-run', '1 problem', {
          problems: [
            { path: 'untilStep', message: 'the flow has no step nope' },
          ],
        }),
      ),
    )
    const { wrapper } = await openTest()
    await type(
      form(wrapper) as unknown as Scope,
      'Distribution',
      'museums.pois',
    )
    await start(wrapper)
    expect(wrapper.find('[data-testid="test-run-failure"]').text()).toContain(
      'untilStep: the flow has no step nope',
    )
  })

  it('checks the params before starting anything', async () => {
    const { wrapper } = await openTest()
    await type(
      form(wrapper) as unknown as Scope,
      'Distribution',
      'museums.pois',
    )
    await button(form(wrapper), 'Change settings for this run').trigger('click')
    await type(form(wrapper) as unknown as Scope, 'Settings as JSON', '[1]')
    await settle(2)
    expect(form(wrapper).text()).toContain('Enter a JSON object')
    expect(
      button(form(wrapper), 'Start dry run').attributes('disabled'),
    ).toBeDefined()
    await type(
      form(wrapper) as unknown as Scope,
      'Settings as JSON',
      '{"pageSize": 20}',
    )
    await start(wrapper)
    expect(
      requestsTo('POST', '/orchestrator/flow-runs/test')[0]!.body,
    ).toMatchObject({
      params: { pageSize: 20 },
    })
  })
})

describe('test run that reuses an earlier run', () => {
  const form = (wrapper: VueWrapper) =>
    wrapper.find('form[aria-label="Test run"]')
  const failedWrite = '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07'

  async function openForTarget() {
    const opened = await openTest()
    await type(
      form(opened.wrapper) as unknown as Scope,
      'Distribution',
      'museums.pois',
    )
    await settle(8)
    return opened.wrapper
  }

  it('offers the runs of the chosen target and the steps to run again only once one is chosen', async () => {
    const wrapper = await openForTarget()
    const reuse = form(wrapper).find('[data-testid="reuse"] select')
    const values = reuse.findAll('option').map((o) => o.attributes('value'))
    expect(values[0]).toBe('')
    expect(values).toContain(failedWrite)
    expect(form(wrapper).find('[data-testid="reuse"] fieldset').exists()).toBe(
      false,
    )
    await reuse.setValue(failedWrite)
    const group = form(wrapper).find('[data-testid="reuse"] fieldset')
    expect(group.findAll('input[type="checkbox"]')).toHaveLength(4)
    await reuse.setValue('')
    expect(form(wrapper).find('[data-testid="reuse"] fieldset').exists()).toBe(
      false,
    )
  })

  it('reuses a run with the steps to run again, a step to stop after and a script draft', async () => {
    useScriptDrafts().set('content.geometry', {
      content: 'from opendatahub_flow import step\n# draft\n',
      baseRevision: 4,
    })
    const wrapper = await openForTarget()
    await form(wrapper)
      .find('[data-testid="reuse"] select')
      .setValue(failedWrite)
    await form(wrapper)
      .findAll('[data-testid="reuse"] fieldset label')
      .find((item) => item.text() === 'geometry')!
      .find('input')
      .setValue(true)
    await type(form(wrapper) as unknown as Scope, 'Stop after step', 'geometry')
    await form(wrapper)
      .find('[data-script="content.geometry"] select')
      .setValue('draft')
    await form(wrapper).trigger('submit')
    await settle(12)
    await openCode(wrapper)
    expect(requestsTo('POST', '/orchestrator/flow-runs/test')[0]!.body).toEqual(
      {
        flow: 'content',
        content: yamlText(wrapper),
        distributionId: 'museums.pois',
        untilStep: 'geometry',
        reuseFrom: failedWrite,
        rerunSteps: ['geometry'],
        scripts: {
          'content.geometry': {
            content: 'from opendatahub_flow import step\n# draft\n',
          },
        },
        dryRun: true,
      },
    )
    expect(wrapper.find('[data-testid="test-run-result"]').exists()).toBe(true)
  })

  it('offers the test run just made as the run to reuse', async () => {
    const wrapper = await openForTarget()
    await form(wrapper).trigger('submit')
    await settle(12)
    await openTestPopover(wrapper)
    await button(
      wrapper.find('[data-testid="test-flow-popover"]') as never,
      'More options',
    ).trigger('click')
    await settle(8)
    expect(form(wrapper).find('[data-testid="reuse"] select').text()).toContain(
      'the test run just made',
    )
  })

  it('says why a run cannot be reused', async () => {
    server.use(
      http.post('*/orchestrator/flow-runs/test', () =>
        problemDocument(409, 'newer-run', 'run x is newer than run y'),
      ),
    )
    const wrapper = await openForTarget()
    await form(wrapper)
      .find('[data-testid="reuse"] select')
      .setValue(failedWrite)
    await form(wrapper).trigger('submit')
    await settle(8)
    expect(wrapper.find('[data-testid="test-run-failure"]').text()).toContain(
      'run x is newer than run y',
    )
  })

  it('has no replay tab and no inputs to replace', async () => {
    const wrapper = await openForTarget()
    expect(wrapper.text()).not.toContain('Replay a step')
    expect(form(wrapper).text()).not.toContain('Inputs to replace')
  })
})

describe('leaving with unsaved changes', () => {
  it('asks before the page is left', async () => {
    const { wrapper, router } = await open(edit, 12, false)
    await connectAfter(wrapper, 'tiles', 'write')
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await router.push('/catalog/pipelines/flows')
    await settle(4)
    expect(ask).toHaveBeenCalled()
    expect(router.currentRoute.value.path).toBe(edit)
    ask.mockReturnValue(true)
    await router.push('/catalog/pipelines/flows')
    await settle(4)
    expect(router.currentRoute.value.path).toBe('/catalog/pipelines/flows')
  })
})

function dropData(initial: Record<string, string> = {}) {
  const store = { ...initial }
  return {
    types: Object.keys(store),
    setData: (type: string, value: string) => {
      store[type] = value
    },
    getData: (type: string) => store[type] ?? '',
    effectAllowed: '',
    dropEffect: '',
  }
}

async function fire(
  target: { element: Element },
  type: string,
  dataTransfer: ReturnType<typeof dropData>,
) {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.assign(event, { dataTransfer })
  target.element.dispatchEvent(event)
  await settle(3)
}

describe('the node details', () => {
  it('has the input, the parameters and the output side by side', async () => {
    const { wrapper } = await open(edit, 12, false)
    await selectStep(wrapper, 'tiles')
    const details = wrapper.find('[data-testid="node-details"]')
    expect(details.find('[data-testid="ndv-input"]').exists()).toBe(true)
    expect(details.find('[data-testid="ndv-params"]').exists()).toBe(true)
    expect(details.find('[data-testid="ndv-output"]').exists()).toBe(true)
    expect(details.findAll('[role="separator"]')).toHaveLength(2)
    expect(nameOfStep(wrapper)).toBe('Publish the map layer')
  })

  it('lists what the steps before it declare, and the flow, when no run is selected', async () => {
    const { wrapper } = await open(edit, 12, false)
    await selectStep(wrapper, 'geometry')
    const input = wrapper.find('[data-testid="ndv-input"]')
    expect(input.find('[data-input-step="fetch"]').text()).toContain('Records')
    expect(input.text()).toContain('No run is selected')
    const groups = input
      .findAll('[data-testid="ndv-flow-group"]')
      .map((group) => group.text())
      .join(' ')
    expect(groups).toContain('settings › pageSize')
    expect(groups).toContain('distribution › access URL')
  })

  it('takes a field dragged from the input onto a parameter', async () => {
    const { wrapper } = await open(edit, 12, false)
    await selectStep(wrapper, 'tiles')
    const field = wrapper.find(
      '[data-testid="ndv-input"] li[data-path="steps.fetch.outputs.records"]',
    )
    const transfer = dropData()
    await fire(field, 'dragstart', transfer)
    expect(transfer.getData('application/x-opendatahub-ref')).toBe(
      'steps.fetch.outputs.records',
    )
    const row = wrapper.find(
      '[data-testid="ndv-params"] [data-input="features"]',
    )
    await fire(row, 'dragover', transfer)
    await fire(row, 'drop', transfer)
    await openCode(wrapper)
    expect(yamlText(wrapper)).toMatch(
      /features: "?\$\{steps\.fetch\.outputs\.records\}"?/,
    )
  })

  it('maps a field with the keyboard-friendly Map button', async () => {
    const { wrapper } = await open(edit, 12, false)
    await selectStep(wrapper, 'tiles')
    await wrapper
      .find(
        '[data-testid="ndv-input"] [data-path="steps.fetch.outputs.records"] .map-button',
      )
      .trigger('click')
    await settle(2)
    await button(
      wrapper.find('[data-testid="ndv-input"]') as never,
      'Map steps.fetch.outputs.records to features',
    ).trigger('click')
    await settle(3)
    expect(wrapper.find('[data-testid="ndv-message"]').text()).toBe(
      'Mapped steps.fetch.outputs.records to features.',
    )
    await openCode(wrapper)
    expect(yamlText(wrapper)).toMatch(
      /features: "?\$\{steps\.fetch\.outputs\.records\}"?/,
    )
  })

  it('moves to the previous and next step, and closes with Escape', async () => {
    const { wrapper } = await open(edit, 12, false)
    await selectStep(wrapper, 'geometry')
    await wrapper.find('[data-testid="ndv-next"]').trigger('click')
    await settle(3)
    expect(nameOfStep(wrapper)).toBe('Publish the map layer')
    await wrapper.find('[data-testid="ndv-previous"]').trigger('click')
    await settle(3)
    expect(nameOfStep(wrapper)).toBe('content.geometry')
    wrapper
      .find('[data-testid="node-details"]')
      .element.dispatchEvent(new Event('cancel', { cancelable: true }))
    await settle(3)
    expect(wrapper.find('[data-testid="node-details"]').exists()).toBe(false)
  })

  it('renames the step from the header', async () => {
    const { wrapper } = await open(edit, 12, false)
    await selectStep(wrapper, 'fetch')
    await wrapper.find('#ndv-name').setValue('Crawl the API')
    await wrapper.find('#ndv-name').trigger('change')
    await settle(3)
    expect(wrapper.find('.vue-flow__node[data-id="fetch"]').text()).toContain(
      'Crawl the API',
    )
  })

  it('shows the declared inputs and outputs of a script', async () => {
    const { wrapper } = await open(edit, 12, false)
    await selectStep(wrapper, 'geometry')
    await openScriptTab(wrapper)
    await wrapper
      .find('[data-testid="script-shape-toggle"] input')
      .setValue(true)
    await settle(2)
    const shape = wrapper.find('[data-testid="script-shape"]')
    expect(shape.text()).toContain('records')
    expect(shape.text()).toContain('None declared')
  })

  it('tests the step as a dry run of the draft up to it', async () => {
    const { wrapper } = await open(edit, 12, false)
    await selectStep(wrapper, 'geometry')
    await settle(6)
    await wrapper.find('[data-testid="test-step"]').trigger('click')
    await settle(12)
    const post = requestsTo('POST', '/orchestrator/flow-runs/test')[0]!
    expect(post.body).toMatchObject({
      flow: 'content',
      untilStep: 'geometry',
      dryRun: true,
    })
    expect(post.body).toHaveProperty('content')
    expect(post.body).toHaveProperty('distributionId')
    expect(post.body).not.toHaveProperty('reuseFrom')
    const output = wrapper.find('[data-testid="ndv-output"]')
    expect(output.find('[data-output="features"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="run-overlay"]').exists()).toBe(true)
  })

  it('reuses the steps of the selected run when it tests a step', async () => {
    const failedWrite = '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07'
    const { wrapper } = await open(`${edit}?run=${failedWrite}`, 14, false)
    await selectStep(wrapper, 'geometry')
    await settle(6)
    await wrapper.find('[data-testid="test-step"]').trigger('click')
    await settle(12)
    expect(
      requestsTo('POST', '/orchestrator/flow-runs/test')[0]!.body,
    ).toMatchObject({
      untilStep: 'geometry',
      reuseFrom: failedWrite,
      rerunSteps: ['geometry'],
      dryRun: true,
    })
  })

  it('shows the values of the steps before it from the selected run', async () => {
    const failedWrite = '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07'
    const { wrapper } = await open(`${edit}?run=${failedWrite}`, 14, false)
    await selectStep(wrapper, 'geometry')
    await settle(10)
    const input = wrapper.find('[data-testid="ndv-input-source"]')
    expect(input.text()).toContain('Values from run')
    const fetch = wrapper.find('[data-input-step="fetch"]')
    expect(fetch.find('[data-output="records"]').exists()).toBe(true)
    await wrapper
      .find('[data-testid="ndv-input"] button[aria-pressed="false"]')
      .trigger('click')
    await settle(8)
    expect(fetch.find('table').exists() || fetch.find('pre').exists()).toBe(
      true,
    )
  })

  it('opens the bindings of the trigger in a modal of the same width as the code', async () => {
    const { wrapper } = await openTrigger()
    expect(
      panelOf(wrapper).find('[data-testid="trigger-panel"]').exists(),
    ).toBe(true)
  })
})

describe('Test flow from the canvas', () => {
  const popover = (wrapper: VueWrapper) =>
    wrapper.find('[data-testid="test-flow-popover"]')

  it('keeps the popover open while a distribution is picked, and Escape closes the list before the popover', async () => {
    const { wrapper } = await open(edit, 12, false)
    await openTestPopover(wrapper)
    const field = popover(wrapper).get('input[role="combobox"]')
    await typeInto(field, 'museums')
    const host = wrapper.get('[data-testid="test-flow-button"]').element
      .parentElement!
    expect(host.querySelector('[role="listbox"]')).not.toBeNull()
    await pickRow('museums.pois')
    expect(popover(wrapper).exists()).toBe(true)
    expect((field.element as HTMLInputElement).value).toBe('museums.pois')

    await typeInto(field, 'mus')
    const escape = () =>
      field.element.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      )
    escape()
    await settle(2)
    expect(field.attributes('aria-expanded')).toBe('false')
    expect(popover(wrapper).exists()).toBe(true)
    escape()
    await settle(2)
    expect(popover(wrapper).exists()).toBe(false)
  })

  it('is a button at the bottom centre that opens a small popover', async () => {
    const { wrapper } = await open(edit, 12, false)
    expect(popover(wrapper).exists()).toBe(false)
    await openTestPopover(wrapper)
    expect(popover(wrapper).exists()).toBe(true)
    expect(popover(wrapper).text()).toContain('writes nothing')
  })

  it('runs the draft dry against the distribution and paints the canvas', async () => {
    const { wrapper } = await open(edit, 12, false)
    await openTestPopover(wrapper)
    await type(
      popover(wrapper) as unknown as Scope,
      'Distribution',
      'museums.pois',
    )
    await popover(wrapper)
      .find('form, [data-testid="start-test-run"]')
      .trigger('submit')
    await settle(12)
    expect(
      requestsTo('POST', '/orchestrator/flow-runs/test')[0]!.body,
    ).toMatchObject({
      flow: 'content',
      distributionId: 'museums.pois',
      dryRun: true,
    })
    expect(wrapper.find('[data-testid="test-run-result"]').text()).toContain(
      'Dry run',
    )
    expect(
      wrapper
        .find(
          '[data-testid="pane-canvas"] .vue-flow__node[data-id="fetch"] .flow-node',
        )
        .attributes('data-status'),
    ).toBe('succeeded')
    expect(popover(wrapper).exists()).toBe(false)
  })

  it('stays out of the way of a viewer', async () => {
    signInAs(['pipeline-viewer'])
    const { wrapper } = await open(edit, 12, false)
    expect(wrapper.find('[data-testid="test-flow-button"]').exists()).toBe(
      false,
    )
  })
})

describe('a script shared with other flows', () => {
  const sharedEdit = '/catalog/pipelines/flows/timeseries/edit'

  async function openShared() {
    const opened = await open(sharedEdit, 14, false)
    await selectStep(opened.wrapper, 'coverage')
    await openScriptTab(opened.wrapper)
    return opened
  }

  it('is read-only with a banner that names the flows that run it', async () => {
    const { wrapper } = await openShared()
    const banner = wrapper.find('[data-testid="script-shared"]')
    expect(banner.text()).toContain(
      'timeseries.coverage is shared by: timeseries, coverage-backfill',
    )
    expect(banner.text()).toContain(
      'A new revision changes their runs once activated.',
    )
    expect(
      wrapper
        .find('[data-section="script"] .cm-content')
        .attributes('aria-readonly'),
    ).toBe('true')
    expect(
      wrapper
        .find(
          '[data-section="script"] form[aria-label="Save a script revision"]',
        )
        .exists(),
    ).toBe(false)
  })

  it('opens an editable script after a confirmation that names the flows', async () => {
    const { wrapper } = await openShared()
    await wrapper.find('[data-testid="edit-shared"]').trigger('click')
    await settle(3)
    const confirm = openDialog()
    expect(confirm.text()).toContain('Edit a shared script?')
    expect(confirm.text()).toContain(
      'timeseries.coverage is also run by coverage-backfill',
    )
    await button(confirm as never, 'Edit the shared script').trigger('click')
    await settle(4)
    expect(wrapper.find('[data-testid="script-shared"]').exists()).toBe(false)
    expect(
      wrapper
        .find('[data-section="script"] .cm-content')
        .attributes('aria-readonly'),
    ).toBe('false')
    expect(
      wrapper
        .find(
          '[data-section="script"] form[aria-label="Save a script revision"]',
        )
        .exists(),
    ).toBe(true)
  })

  it('makes a copy for this flow and runs the step on it', async () => {
    const { wrapper } = await openShared()
    await wrapper.find('[data-testid="make-copy"]').trigger('click')
    await settle(3)
    const dialog = openDialog()
    expect(dialog.find('input').element.value).toBe('timeseries.coverage')
    await dialog.find('form').trigger('submit')
    await settle(4)
    expect(dialog.text()).toContain('already exists')
    await dialog.find('input').setValue('timeseries.coverage-local')
    await dialog.find('form').trigger('submit')
    await settle(10)
    const post = requestsTo(
      'POST',
      '/orchestrator/scripts/timeseries.coverage-local/revisions',
    )[0]!
    expect(post.body).toMatchObject({
      language: 'python',
      activate: true,
      message: 'Copy of timeseries.coverage for timeseries',
    })
    expect(
      requestsTo('POST', '/orchestrator/scripts/timeseries.coverage/revisions'),
    ).toHaveLength(0)
    await openCode(wrapper)
    expect(yamlText(wrapper)).toContain('uses: timeseries.coverage-local')
    expect(wrapper.find('[data-testid="script-shared"]').exists()).toBe(false)
  })

  it('opens a script only this flow runs for editing at once', async () => {
    const { wrapper } = await open(edit, 12, false)
    await selectStep(wrapper, 'geometry')
    await openScriptTab(wrapper)
    expect(wrapper.find('[data-testid="script-shared"]').exists()).toBe(false)
    expect(
      wrapper
        .find('[data-section="script"] .cm-content')
        .attributes('aria-readonly'),
    ).toBe('false')
  })
})

describe('a new script from the nodes panel', () => {
  async function startNew(name = 'content.tidy-up') {
    const opened = await open(edit, 12, false)
    const { wrapper } = opened
    await button(wrapper, 'Add a step after fetch').trigger('click')
    await settle(3)
    await wrapper.find('[data-testid="new-script"]').trigger('click')
    await settle(3)
    const dialog = openDialog()
    await dialog.find('input').setValue(name)
    await dialog.find('form').trigger('submit')
    await settle(10)
    return opened
  }

  it('adds the step and opens its details on a starter with declared outputs', async () => {
    const { wrapper } = await startNew()
    expect(nameOfStep(wrapper)).toBe('content.tidy-up')
    const section = panelOf(wrapper).find('[data-section="script"]')
    expect(section.find('[data-testid="script-new"]').text()).toContain(
      'content.tidy-up does not exist yet',
    )
    const view = EditorView.findFromDOM(
      section.find('.cm-editor').element as HTMLElement,
    )!
    const source = view.state.doc.toString()
    expect(source).toContain('from opendatahub_flow import step')
    expect(source).toContain('Outputs')
  })

  it('saves revision 1 and activates it from the details', async () => {
    const { wrapper } = await startNew()
    const section = panelOf(wrapper).find('[data-section="script"]')
    await section.find('form').trigger('submit')
    await settle(10)
    const post = requestsTo(
      'POST',
      '/orchestrator/scripts/content.tidy-up/revisions',
    )[0]!
    expect(post.body).toMatchObject({ language: 'python', activate: true })
    expect(post.body).not.toHaveProperty('baseRevision')
    expect((post.body as { content: string }).content).toContain(
      'opendatahub_flow',
    )
    await openCode(wrapper)
    expect(yamlText(wrapper)).toMatch(
      /id: tidy-up\s+kind: script\s+uses: content.tidy-up/,
    )
    expect(yamlText(wrapper)).toMatch(/outputs:\s+result:/)
  })
})
