import { forEachDiagnostic } from '@codemirror/lint'
import { EditorView } from '@codemirror/view'
import { DOMWrapper, type VueWrapper } from '@vue/test-utils'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { server } from '../../../test/mocks/server.ts'
import { field } from '../../../test/queries.ts'
import { mountApp, settle } from '../../../test/support.ts'
import {
  resetScriptDrafts,
  useScriptDrafts,
} from '../../composables/use-script-drafts.ts'

type Scope = VueWrapper | DOMWrapper<Element>

interface Seen {
  method: string
  path: string
  body?: unknown
}

const edit = '/catalog/pipelines/scripts/content.geometry/edit'
const revisionsPath = '/orchestrator/scripts/content.geometry/revisions'
const activatePath = '/orchestrator/scripts/content.geometry/activate'
let cleanup: (() => void) | undefined
const seen: Seen[] = []

beforeEach(() => {
  seen.length = 0
  server.events.on('request:start', async ({ request }) => {
    const url = new URL(request.url)
    seen.push({
      method: request.method,
      path: decodeURIComponent(url.pathname),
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
  vi.unstubAllGlobals()
  resetScriptDrafts()
})

async function open(path: string, roles?: string[]) {
  const mounted = await mountApp(path, roles ? { roles } : {})
  cleanup = mounted.cleanup
  await settle(10)
  return mounted
}

function buttons(scope: Scope) {
  return scope.findAll('button')
}

function button(scope: Scope, text: string) {
  const found = buttons(scope).find(
    (item) =>
      item.text().includes(text) ||
      item.attributes('aria-label')?.includes(text),
  )
  if (!found) throw new Error(`No button ${text}`)
  return found
}

function hasButton(scope: Scope, text: string) {
  return buttons(scope).some(
    (item) =>
      item.text().includes(text) ||
      item.attributes('aria-label')?.includes(text),
  )
}

const requestsTo = (method: string, path: string) =>
  seen.filter((item) => item.method === method && item.path === path)

function editorOf(wrapper: VueWrapper) {
  return EditorView.findFromDOM(
    wrapper.find('[data-test="code-editor"] .cm-editor').element as HTMLElement,
  )!
}

function setSource(wrapper: VueWrapper, text: string) {
  const view = editorOf(wrapper)
  view.dispatch({
    changes: { from: 0, to: view.state.doc.length, insert: text },
  })
}

async function showTab(wrapper: VueWrapper, label: string) {
  await wrapper
    .findAll('[role="tab"]')
    .find((tab) => tab.text().startsWith(label))!
    .trigger('mousedown')
  await settle(6)
}

async function submitStore(wrapper: VueWrapper) {
  await wrapper.find('form[aria-label="Store a revision"]').trigger('submit')
}

async function store(wrapper: VueWrapper, message = 'Round harder') {
  await field(wrapper, 'What changed').setValue(message)
  await submitStore(wrapper)
  await settle(8)
}

function dialogOf() {
  return new DOMWrapper(document.body.querySelector('[role="dialog"]')!)
}

const original = (wrapper: VueWrapper) => editorOf(wrapper).state.doc.toString()
const storeFormExists = (wrapper: VueWrapper) =>
  wrapper.find('form[aria-label="Store a revision"]').exists()

describe('loading', () => {
  it('puts the newest revision in the editor and names it as the base', async () => {
    const { wrapper } = await open(edit)
    expect(wrapper.find('h1').text()).toBe('Edit content.geometry')
    expect(original(wrapper)).toContain('round(lon, 6)')
    expect(wrapper.find('[data-test="base"]').text()).toBe('From revision 4')
    expect(wrapper.find('[data-test="dirty"]').exists()).toBe(false)
    const content = wrapper.find('.cm-content')
    expect(content.attributes('aria-label')).toBe(
      'Python source of content.geometry',
    )
    expect(content.attributes('aria-readonly')).toBe('false')
  })

  it('says so when the script does not exist', async () => {
    const { wrapper } = await open('/catalog/pipelines/scripts/nope/edit')
    expect(wrapper.text()).toContain('script nope not found')
  })
})

describe('role gating', () => {
  it.each([['pipeline-viewer'], ['pipeline-operator']])(
    'shows the source read-only to %s',
    async (role) => {
      const { wrapper } = await open(edit, [role])
      expect(wrapper.find('[data-test="read-only"]').text()).toContain(
        'pipeline-author',
      )
      expect(original(wrapper)).toContain('round(lon, 6)')
      expect(wrapper.find('.cm-content').attributes('aria-readonly')).toBe(
        'true',
      )
      expect(storeFormExists(wrapper)).toBe(false)
      expect(hasButton(wrapper, 'Discard changes')).toBe(false)
      await showTab(wrapper, 'Revisions')
      expect(hasButton(wrapper, 'Load in editor')).toBe(false)
      expect(hasButton(wrapper, 'Activate')).toBe(false)
      expect(hasButton(wrapper, 'Compare')).toBe(true)
    },
  )

  it('lets an author edit, store and activate', async () => {
    const { wrapper } = await open(edit)
    expect(wrapper.find('[data-test="read-only"]').exists()).toBe(false)
    expect(storeFormExists(wrapper)).toBe(true)
    await showTab(wrapper, 'Revisions')
    expect(hasButton(wrapper, 'Load in editor')).toBe(true)
    expect(hasButton(wrapper, 'Activate revision 3')).toBe(true)
  })

  it('keeps the tab in the address and opens a link on it', async () => {
    const { wrapper, router } = await open(edit)
    await showTab(wrapper, 'Revisions')
    expect(router.currentRoute.value.query).toEqual({ view: 'revisions' })
    await showTab(wrapper, 'Source')
    expect(router.currentRoute.value.query).toEqual({})
    cleanup?.()
    const linked = await open(`${edit}?view=revisions`)
    expect(hasButton(linked.wrapper, 'Load in editor')).toBe(true)
  })

  it('refuses a new script to someone who is not an author', async () => {
    const { wrapper, router } = await open('/catalog/pipelines/scripts/new', [
      'pipeline-operator',
    ])
    expect(router.currentRoute.value.path).toBe(
      '/catalog/pipelines/scripts/new',
    )
    expect(wrapper.text()).toContain('pipeline-author')
    expect(storeFormExists(wrapper)).toBe(false)
  })
})

describe('storing a revision', () => {
  it('sends the edit with the revision it started from', async () => {
    const { wrapper } = await open(edit)
    const next = `${original(wrapper)}# more\n`
    setSource(wrapper, next)
    await settle(2)
    expect(wrapper.find('[data-test="dirty"]').exists()).toBe(true)
    await store(wrapper)
    expect(requestsTo('POST', revisionsPath)[0]!.body).toEqual({
      language: 'python',
      content: next,
      message: 'Round harder',
      baseRevision: 4,
      activate: false,
    })
    expect(wrapper.find('[data-test="notice"]').text()).toBe(
      'Stored revision 5. It is not active yet.',
    )
    expect(wrapper.find('[data-test="base"]').text()).toBe('From revision 5')
    expect(wrapper.find('[data-test="dirty"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="activate-latest"]').text()).toContain(
      'Activate revision 5',
    )
    expect(wrapper.text()).toContain(
      'Revision 5 is stored but not active; runs still use revision',
    )
    await showTab(wrapper, 'Revisions')
    expect(wrapper.find('[data-test="revisions"]').text()).toContain('r5')
  })

  it('needs a message before it stores anything', async () => {
    const { wrapper } = await open(edit)
    setSource(wrapper, `${original(wrapper)}# more\n`)
    await settle(2)
    await submitStore(wrapper)
    await settle(2)
    expect(wrapper.text()).toContain('Say why it changed.')
    expect(requestsTo('POST', revisionsPath)).toHaveLength(0)
  })

  it('does not offer to store what has not changed', async () => {
    const { wrapper } = await open(edit)
    expect(
      button(wrapper, 'Store revision').attributes('disabled'),
    ).toBeDefined()
  })

  it('keeps the edit and marks the lines of a compile problem', async () => {
    const { wrapper } = await open(edit)
    const broken = original(wrapper).replace(
      'def geometry(records):',
      'def geometry(records)',
    )
    setSource(wrapper, broken)
    await settle(2)
    await store(wrapper)

    const failure = wrapper.find('[data-test="failure"]')
    expect(failure.text()).toContain('The script was not stored')
    expect(failure.text()).toContain(
      "Line 5, column 22: SyntaxError: expected ':'",
    )
    expect(original(wrapper)).toBe(broken)
    expect(wrapper.find('[data-test="dirty"]').exists()).toBe(true)

    const marked: { from: number; to: number; message: string }[] = []
    forEachDiagnostic(editorOf(wrapper).state, (diagnostic, from, to) =>
      marked.push({ from, to, message: diagnostic.message }),
    )
    expect(marked).toHaveLength(1)
    const view = editorOf(wrapper)
    expect(view.state.doc.lineAt(marked[0]!.from).number).toBe(5)
    expect(marked[0]!.message).toBe("SyntaxError: expected ':'")
    expect(wrapper.find('.cm-lint-marker-error').exists()).toBe(true)
  })

  it('moves the cursor to the line of a problem', async () => {
    const { wrapper } = await open(edit)
    setSource(
      wrapper,
      original(wrapper).replace(
        'def geometry(records):',
        'def geometry(records)',
      ),
    )
    await settle(2)
    await store(wrapper)
    await button(wrapper, 'Line 5').trigger('click')
    await settle(2)
    const view = editorOf(wrapper)
    expect(view.state.doc.lineAt(view.state.selection.main.head).number).toBe(5)
  })

  it('shows what the engine returns when it only checks the text', async () => {
    server.use(
      http.post('*/orchestrator/scripts/:script/revisions', () =>
        HttpResponse.json(
          {
            type: 'https://opendatahub.com/problems/invalid-script',
            title: 'Invalid script',
            status: 422,
            detail: '1 problem',
            problems: [{ path: 'content', message: 'the script is empty' }],
          },
          {
            status: 422,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      ),
    )
    const { wrapper } = await open(edit)
    setSource(wrapper, ' ')
    await settle(2)
    await store(wrapper)
    expect(wrapper.find('[data-test="failure"]').text()).toContain(
      'content: the script is empty',
    )
    expect(wrapper.find('.cm-lint-marker-error').exists()).toBe(false)
  })

  it('reports nothing stored when the source equals the newest revision', async () => {
    const { wrapper } = await open(edit)
    setSource(wrapper, `${original(wrapper)}\n`)
    await settle(2)
    server.use(
      http.post('*/orchestrator/scripts/:script/revisions', () =>
        HttpResponse.json({
          script: 'content.geometry',
          revision: 4,
          sha256: 'a'.repeat(64),
          language: 'python',
          content: 'x = 1\n',
          message: 'Round to six decimals',
          author: 'alice',
          writerKind: 'human',
          createdAt: '2026-11-22T09:30:00Z',
          active: true,
        }),
      ),
    )
    await store(wrapper)
    expect(wrapper.find('[data-test="notice"]').text()).toContain(
      'Nothing stored',
    )
  })

  it('creates a script that does not exist yet', async () => {
    const { wrapper, router } = await open('/catalog/pipelines/scripts/new')
    expect(wrapper.find('h1').text()).toBe('New script')
    expect(original(wrapper)).toContain('def main(ctx):')
    await field(wrapper, 'Name').setValue('Bad Name')
    await store(wrapper, 'First version')
    expect(wrapper.text()).toContain('Use dotted lower-case segments')
    await field(wrapper, 'Name').setValue('content.labels')
    await store(wrapper, 'First version')
    const post = requestsTo(
      'POST',
      '/orchestrator/scripts/content.labels/revisions',
    )[0]!
    expect(post.body).not.toHaveProperty('baseRevision')
    expect(router.currentRoute.value.path).toBe(
      '/catalog/pipelines/scripts/content.labels/edit',
    )
  })
})

describe('a stale base', () => {
  const newer = {
    script: 'content.geometry',
    revision: 5,
    sha256: 'b'.repeat(64),
    language: 'python',
    message: 'Log the count',
    author: 'bob',
    writerKind: 'human',
    createdAt: '2026-11-22T10:30:00Z',
    active: false,
    parentRevision: 4,
  }

  function someoneStoredRevision5(content: string) {
    server.use(
      http.post(
        '*/orchestrator/scripts/:script/revisions',
        () =>
          HttpResponse.json(
            {
              type: 'https://opendatahub.com/problems/stale-revision',
              title: 'Conflict',
              status: 409,
              detail:
                'content.geometry is at revision 5, the edit started from revision 4',
            },
            {
              status: 409,
              headers: { 'Content-Type': 'application/problem+json' },
            },
          ),
        { once: true },
      ),
      http.get('*/orchestrator/scripts/:script/revisions', ({ request }) =>
        new URL(request.url).searchParams.get('pagesize') === '1'
          ? HttpResponse.json({ items: [newer] })
          : undefined,
      ),
      http.get('*/orchestrator/scripts/:script/revisions/5', () =>
        HttpResponse.json({ ...newer, content }),
      ),
    )
  }

  it('offers to reload and reapply the edits, and merges edits to other lines', async () => {
    const { wrapper } = await open(edit)
    const mine = original(wrapper)
    someoneStoredRevision5(`${mine}# bob was here\n`)
    setSource(wrapper, `# my note\n${mine}`)
    await settle(2)
    await store(wrapper)

    const banner = wrapper.find('[data-test="stale"]')
    expect(banner.text()).toContain('Revision 5 was stored by bob')
    expect(banner.text()).toContain('revision 4')
    expect(original(wrapper)).toBe(`# my note\n${mine}`)

    await button(banner, 'Reload and reapply my edits').trigger('click')
    await settle(4)
    expect(wrapper.find('[data-test="stale"]').exists()).toBe(false)
    expect(original(wrapper)).toBe(`# my note\n${mine}# bob was here\n`)
    expect(wrapper.find('[data-test="base"]').text()).toBe('From revision 5')
    expect(wrapper.find('[data-test="notice"]').text()).toContain(
      'reapplied on revision 5',
    )

    await store(wrapper, 'Merged')
    const posts = requestsTo('POST', revisionsPath)
    expect(posts).toHaveLength(2)
    expect(posts[1]!.body).toMatchObject({ baseRevision: 5, message: 'Merged' })
  })

  it('keeps the text and says so when the edits overlap', async () => {
    const { wrapper } = await open(edit)
    const mine = original(wrapper)
    someoneStoredRevision5(mine.replace('"GpsInfo"', '"Geo"'))
    setSource(wrapper, mine.replace('"GpsInfo"', '"LatLon"'))
    await settle(2)
    await store(wrapper)
    await button(wrapper, 'Reload and reapply my edits').trigger('click')
    await settle(4)
    expect(original(wrapper)).toBe(mine.replace('"GpsInfo"', '"LatLon"'))
    expect(wrapper.find('[data-test="notice"]').text()).toContain(
      'touch the same lines as revision 5',
    )
    expect(wrapper.find('[data-test="base"]').text()).toBe('From revision 5')
    expect(wrapper.find('[data-test="dirty"]').exists()).toBe(true)
  })

  it('can drop the edits and take the newer revision', async () => {
    const { wrapper } = await open(edit)
    const mine = original(wrapper)
    someoneStoredRevision5('x = 5\n')
    setSource(wrapper, `# my note\n${mine}`)
    await settle(2)
    await store(wrapper)
    await button(wrapper, 'Discard my edits and load revision 5').trigger(
      'click',
    )
    await settle(4)
    expect(original(wrapper)).toBe('x = 5\n')
    expect(wrapper.find('[data-test="dirty"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="stale"]').exists()).toBe(false)
  })
})

describe('revision history and diff', () => {
  it('shows two revisions side by side', async () => {
    const { wrapper } = await open(edit)
    await showTab(wrapper, 'Revisions')
    await button(wrapper, 'Compare revision 4').trigger('click')
    await settle(8)
    const pane = wrapper.find('[data-test="diff-pane"]')
    expect(pane.attributes('data-layout')).toBe('side')
    const editors = pane.findAll('.cm-editor')
    expect(editors).toHaveLength(2)
    expect(
      editors.map((item) =>
        EditorView.findFromDOM(
          item.element as HTMLElement,
        )!.state.doc.toString(),
      ),
    ).toEqual([
      expect.stringContaining('[lon, lat]'),
      expect.stringContaining('round(lon, 6)'),
    ])
    expect(wrapper.text()).toContain('Revision 3')
    expect(pane.find('.cm-changedLine').exists()).toBe(true)
  })

  it('falls back to one unified view on a narrow screen', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }))
    const { wrapper } = await open(edit)
    await showTab(wrapper, 'Revisions')
    await button(wrapper, 'Compare revision 4').trigger('click')
    await settle(8)
    const pane = wrapper.find('[data-test="diff-pane"]')
    expect(pane.attributes('data-layout')).toBe('unified')
    expect(pane.findAll('.cm-editor')).toHaveLength(1)
    expect(pane.text()).toContain('[lon, lat]')
    expect(pane.text()).toContain('round(lon, 6)')
  })

  it('shows the unsaved changes against the base revision', async () => {
    const { wrapper } = await open(edit)
    expect(button(wrapper, 'Show changes').attributes('disabled')).toBeDefined()
    setSource(wrapper, `${original(wrapper)}# more\n`)
    await settle(2)
    await button(wrapper, 'Show changes').trigger('click')
    await settle(2)
    const changes = wrapper.find('#changes')
    expect(changes.find('[data-layout="side"]').exists()).toBe(true)
    expect(changes.text()).toContain('Revision 4')
    expect(changes.text()).toContain('Your edit')
  })

  it('puts the source of an earlier revision in the editor', async () => {
    const { wrapper } = await open(edit)
    await showTab(wrapper, 'Revisions')
    await button(wrapper, 'Load in editor, revision 3').trigger('click')
    await settle(8)
    expect(original(wrapper)).toContain('[lon, lat]')
    expect(original(wrapper)).not.toContain('round(lon, 6)')
    expect(wrapper.find('[data-test="base"]').text()).toBe('From revision 4')
    expect(wrapper.find('[data-test="dirty"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="notice"]').text()).toContain(
      'source of revision 3',
    )
  })

  it('discards the edits back to the base revision', async () => {
    const { wrapper } = await open(edit)
    const base = original(wrapper)
    setSource(wrapper, 'x = 1\n')
    await settle(2)
    await button(wrapper, 'Discard changes').trigger('click')
    await settle(2)
    expect(original(wrapper)).toBe(base)
  })
})

describe('activation', () => {
  async function askToActivate(wrapper: VueWrapper, revision: number) {
    await showTab(wrapper, 'Revisions')
    await button(wrapper, `Activate revision ${revision}`).trigger('click')
    await settle(4)
  }

  it('says what an activation changes, creates no flow revision and shows the script active', async () => {
    const { wrapper } = await open(edit)
    await askToActivate(wrapper, 3)
    const dialog = dialogOf()
    expect(dialog.find('h2').text()).toBe(
      'Roll content.geometry back to revision 3?',
    )
    const effect = dialog.find('[data-test="activation-effect"]').text()
    expect(effect).toContain('use revision 3 instead of revision 4')
    expect(effect).toContain('binding that pins the script keep theirs')
    expect(dialog.find('[data-test="activation-flows"]').exists()).toBe(false)

    await dialog.find('form').trigger('submit')
    await settle(8)
    expect(requestsTo('POST', activatePath)[0]!.body).toEqual({
      revision: 3,
      message: 'Activate revision 3',
      force: false,
    })
    expect(dialogOf().find('[data-test="activation-result"]').text()).toContain(
      'Every run that starts from now on',
    )
    expect(
      dialogOf().find('a[href^="/catalog/pipelines/flows/"]').exists(),
    ).toBe(false)
    const row = wrapper
      .findAll('[data-revision="3"]')
      .map((item) => item.text())
      .join(' ')
    expect(row).toContain('Active')
  })

  it('sends the reason the person gave', async () => {
    const { wrapper } = await open(edit)
    await askToActivate(wrapper, 2)
    await dialogOf().find('input').setValue('Back to GpsInfo')
    await dialogOf().find('form').trigger('submit')
    await settle(6)
    expect(requestsTo('POST', activatePath)[0]!.body).toMatchObject({
      revision: 2,
      message: 'Back to GpsInfo',
    })
  })

  it('reports a refusal that lists no problems', async () => {
    server.use(
      http.post('*/orchestrator/scripts/:script/activate', () =>
        HttpResponse.json(
          {
            type: 'https://opendatahub.com/problems/not-found',
            title: 'Not found',
            status: 404,
            detail: 'revision 3 not found',
          },
          {
            status: 404,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      ),
    )
    const { wrapper } = await open(edit)
    await askToActivate(wrapper, 3)
    await dialogOf().find('form').trigger('submit')
    await settle(6)
    expect(dialogOf().text()).toContain('revision 3 not found')
  })

  it('activates the newest revision right after it was stored', async () => {
    const { wrapper } = await open(edit)
    setSource(wrapper, `${original(wrapper)}# more\n`)
    await settle(2)
    await store(wrapper)
    await button(wrapper, 'Activate revision 5…').trigger('click')
    await settle(4)
    expect(dialogOf().find('h2').text()).toBe(
      'Activate revision 5 of content.geometry?',
    )
    await dialogOf().find('form').trigger('submit')
    await settle(8)
    expect(requestsTo('POST', activatePath)[0]!.body).toMatchObject({
      revision: 5,
    })
    expect(wrapper.find('[data-test="activate-latest"]').exists()).toBe(false)
  })
})

describe('drafts for the flow editor', () => {
  it('shares the unsaved text and takes it back when the editor is opened again', async () => {
    const { wrapper } = await open(edit)
    const next = `${original(wrapper)}# draft\n`
    setSource(wrapper, next)
    await settle(3)
    expect(useScriptDrafts().get('content.geometry')).toEqual({
      content: next,
      baseRevision: 4,
    })
    cleanup?.()
    const again = await open(edit)
    expect(original(again.wrapper)).toBe(next)
    expect(again.wrapper.find('[data-test="dirty"]').exists()).toBe(true)
  })

  it('drops the draft when the edit is discarded or stored', async () => {
    const { wrapper } = await open(edit)
    setSource(wrapper, `${original(wrapper)}# draft\n`)
    await settle(3)
    await button(wrapper, 'Discard changes').trigger('click')
    await settle(3)
    expect(useScriptDrafts().get('content.geometry')).toBeUndefined()
    setSource(wrapper, `${original(wrapper)}# again\n`)
    await settle(3)
    await store(wrapper)
    expect(useScriptDrafts().get('content.geometry')).toBeUndefined()
  })
})
