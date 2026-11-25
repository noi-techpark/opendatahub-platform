import {
  expect,
  type APIResponse,
  type Locator,
  type Page,
} from '@playwright/test'
import { catalogApi, openAs, type Persona } from './support.ts'

/** A scratch name that cannot collide with a seeded one or with another run. */
export function unique(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}`
}

export interface Binding {
  id: string
  scope: string
  flow: string
  enabled: boolean
  schedule: { everySeconds: number } | null
  paused: { pausedBy: string; reason?: string } | null
  distributionId?: string
  datasetId?: string
}

export interface Pause {
  key: string
  scope: string
  flow?: string
  bindingId?: string
}

/**
 * The engine's HTTP API as the signed-in person: the app sends its bearer to the edge, so the
 * specs borrow the one it sends instead of holding credentials of their own.
 */
export class Engine {
  private token = ''

  constructor(private readonly page: Page) {
    page.on('request', (request) => {
      const header = request.headers()['authorization']
      if (header && request.url().includes('/orchestrator/'))
        this.token = header
    })
  }

  private async headers() {
    await expect.poll(() => this.token, { timeout: 30_000 }).not.toBe('')
    return { Authorization: this.token }
  }

  private async send(
    method: 'get' | 'post' | 'delete',
    path: string,
    data?: unknown,
  ) {
    const response: APIResponse = await this.page.request[method](
      `${catalogApi}${path}`,
      { headers: await this.headers(), ...(data ? { data } : {}) },
    )
    return response
  }

  async json<T>(path: string): Promise<T> {
    const response = await this.send('get', path)
    expect(response.status(), `GET ${path}`).toBe(200)
    return (await response.json()) as T
  }

  /** The active (none for a flow or script that was never activated) and the latest revision. */
  async pointers(kind: 'flows' | 'scripts', name: string) {
    const found = await this.findPointers(kind, name)
    if (!found) throw new Error(`${kind} ${name} is not registered`)
    return found
  }

  /** `undefined` when the flow or script does not exist yet. */
  async findPointers(kind: 'flows' | 'scripts', name: string) {
    const list = await this.json<
      { name: string; activeRevision?: number | null; latestRevision: number }[]
    >(`/orchestrator/${kind}`)
    const item = list.find((entry) => entry.name === name)
    if (!item) return undefined
    return {
      active: item.activeRevision ?? undefined,
      latest: item.latestRevision,
    }
  }

  /** Stores a new revision of a flow, creating the flow when the name is new; never activates it. */
  async storeFlow(name: string, content: string, message: string) {
    const response = await this.send(
      'post',
      `/orchestrator/flows/${name}/revisions`,
      { content, message, activate: false },
    )
    expect(
      [200, 201],
      `store flow ${name}: ${await response.text()}`,
    ).toContain(response.status())
  }

  /** The source of a revision of a script. */
  async scriptSource(name: string, revision: number) {
    const found = await this.json<{ content: string }>(
      `/orchestrator/scripts/${name}/revisions/${revision}`,
    )
    return found.content
  }

  /** Stores a revision of a script, creating it with the first one; never activates it. */
  async storeScript(
    name: string,
    content: string,
    message: string,
    baseRevision?: number,
  ) {
    const response = await this.send(
      'post',
      `/orchestrator/scripts/${name}/revisions`,
      {
        language: 'python',
        content,
        message,
        ...(baseRevision === undefined ? {} : { baseRevision }),
      },
    )
    expect(
      [200, 201],
      `store script ${name}: ${await response.text()}`,
    ).toContain(response.status())
  }

  async deactivate(kind: 'flows', name: string, message: string) {
    const response = await this.send(
      'post',
      `/orchestrator/${kind}/${name}/deactivate`,
      { message },
    )
    expect(response.status(), `deactivate ${name}`).toBe(200)
  }

  async activate(
    kind: 'flows' | 'scripts',
    name: string,
    revision: number,
    message: string,
  ) {
    const response = await this.send(
      'post',
      `/orchestrator/${kind}/${name}/activate`,
      {
        revision,
        message,
        force: false,
      },
    )
    expect(response.status(), `activate ${kind} ${name} r${revision}`).toBe(200)
  }

  /** Starts a dry test run and waits until it has succeeded; returns its id. */
  async dryRun(flow: string, distributionId: string) {
    const response = await this.send('post', '/orchestrator/flow-runs/test', {
      flow,
      distributionId,
    })
    expect(response.status(), 'start a dry run').toBe(202)
    const { id } = (await response.json()) as { id: string }
    await expect
      .poll(
        async () =>
          (
            await this.json<{ run: { status: string } }>(
              `/orchestrator/flow-runs/${id}`,
            )
          ).run.status,
        { timeout: 120_000 },
      )
      .toBe('succeeded')
    return id
  }

  async bindings(query = '') {
    const response = await this.send('get', `/orchestrator/bindings${query}`)
    expect(response.status(), 'list bindings').toBe(200)
    return (await response.json()) as Binding[]
  }

  async binding(id: string) {
    const response = await this.send(
      'get',
      `/orchestrator/bindings/${encodeURIComponent(id)}`,
    )
    return response.status() === 200
      ? ((await response.json()) as Binding)
      : null
  }

  async pauses() {
    const response = await this.send('get', '/orchestrator/pauses')
    expect(response.status(), 'list pauses').toBe(200)
    return (await response.json()) as Pause[]
  }

  async deleteBinding(id: string) {
    await this.send(
      'delete',
      `/orchestrator/bindings/${encodeURIComponent(id)}`,
    )
  }

  async resume(bindingIds: string[], global = false) {
    await this.send('post', '/orchestrator/bindings/resume', {
      bindingIds,
      global,
    })
  }

  /** Lifts the pauses that were not there before, so a failed spec cannot leave the stack held. */
  async restore(before: Pause[]) {
    const known = new Set(before.map((pause) => pause.key))
    const added = (await this.pauses()).filter((pause) => !known.has(pause.key))
    const ids = added.flatMap((pause) =>
      pause.bindingId ? [pause.bindingId] : [],
    )
    const global = added.some((pause) => pause.key === 'global')
    if (ids.length || global) await this.resume(ids, global)
  }
}

/** Signs in as a persona, opens a path and returns the engine API of that person. */
export async function openEngine(page: Page, persona: Persona, path: string) {
  const engine = new Engine(page)
  await openAs(page, persona, path)
  return engine
}

export async function expectNoPauses(engine: Engine, before: Pause[]) {
  const now = await engine.pauses()
  expect(
    now.map((pause) => pause.key).sort(),
    'the spec left the pauses as it found them',
  ).toEqual(before.map((pause) => pause.key).sort())
}

/**
 * The design-system checkbox hides its input, so a person clicks its label: this is the label that
 * wraps the checkbox of this exact accessible name.
 */
export function checkboxLabel(scope: Page | Locator, name: string | RegExp) {
  return scope.locator('label').filter({
    has: scope.getByRole('checkbox', {
      name,
      exact: typeof name === 'string',
    }),
  })
}

/** Runs a body that pauses things and lifts whatever it paused, also when the body fails. */
export async function restoring(engine: Engine, body: () => Promise<void>) {
  const before = await engine.pauses()
  try {
    await body()
  } finally {
    await engine.restore(before)
  }
  await expectNoPauses(engine, before)
}
