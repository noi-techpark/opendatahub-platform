import type { FlowDoc } from '../../../flowdoc/index.ts'
import type { Issue } from '../forms/messages.ts'
import type {
  ScriptOverride,
  TestRunRequest,
} from '../../../composables/engine-types.ts'

export interface ScriptUse {
  name: string
  // The `@N` every step of the flow pins; absent when no step pins or the steps differ.
  pinned?: number
  // The steps pin different revisions, or some pin and some follow the run. The engine refuses
  // such a flow, but a draft can hold it while it is being edited.
  mixed?: boolean
  steps: string[]
}

// The scripts a flow's script steps run, with the revision the steps pin. A test run's choice
// replaces what a step pins as well, so every step of a script is listed under it.
export function scriptsUsed(flow: FlowDoc): ScriptUse[] {
  const found = new Map<string, { steps: string[]; pins: (number | null)[] }>()
  const steps = flow.definition?.steps
  if (!Array.isArray(steps)) return []
  for (const step of steps as Record<string, unknown>[]) {
    if (step?.kind !== 'script' || typeof step.uses !== 'string') continue
    const [name = '', pin] = step.uses.split('@')
    if (!name) continue
    const use = found.get(name) ?? { steps: [], pins: [] }
    use.steps.push(String(step.id))
    use.pins.push(
      pin !== undefined && Number.isInteger(Number(pin)) ? Number(pin) : null,
    )
    found.set(name, use)
  }
  return [...found.entries()]
    .map(([name, { steps: used, pins }]): ScriptUse => {
      const first = pins[0]
      const uniform = pins.every((pin) => pin === first)
      return {
        name,
        steps: used,
        ...(uniform && first !== null && first !== undefined
          ? { pinned: first }
          : {}),
        ...(uniform ? {} : { mixed: true }),
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}

// How one script runs in a test: the revision a run resolves (the binding's pin, the step's
// `@revision`, else the active one), a stored revision, or the draft from the script editor.
export type ScriptChoice =
  | { kind: 'default' }
  | { kind: 'revision'; revision: number }
  | { kind: 'draft' }

export function overrideOf(
  choice: ScriptChoice,
  draft: string | undefined,
): ScriptOverride | undefined {
  if (choice.kind === 'revision') return { revision: choice.revision }
  if (choice.kind === 'draft' && draft !== undefined) return { content: draft }
  return undefined
}

export type JsonObject =
  | { ok: true; value: Record<string, unknown> | undefined }
  | { ok: false; error: Issue }

// An optional JSON object typed by a person; an empty text is no object at all.
export function parseJsonObject(text: string): JsonObject {
  if (!text.trim()) return { ok: true, value: undefined }
  try {
    const value: unknown = JSON.parse(text)
    if (typeof value !== 'object' || value === null || Array.isArray(value))
      return {
        ok: false,
        error: {
          key: 'backoffice.pipelines.testRun.jsonObject',
          values: { example: '{"pageSize": 20}' },
        },
      }
    return { ok: true, value: value as Record<string, unknown> }
  } catch (error) {
    return {
      ok: false,
      error: {
        key: 'backoffice.pipelines.testRun.jsonInvalid',
        // The parser's own wording says where the JSON breaks; it is not app text.
        values: { reason: (error as Error).message },
      },
    }
  }
}

export interface TestRunChoices {
  flow: string
  // The YAML to run, or the stored revision (absent: the active one).
  source: { draft: string } | { revision?: number }
  target: { distributionId?: string; datasetId?: string }
  untilStep?: string
  // A run of the same flow and target whose succeeded steps are reused when their memo key matches.
  reuseFrom?: string
  // Steps that run again although their memo key matches; only with `reuseFrom`.
  rerunSteps?: string[]
  dryRun: boolean
  params?: Record<string, unknown>
  scripts: Record<string, ScriptOverride>
}

export function testRunRequest(choices: TestRunChoices): TestRunRequest {
  const { source, target } = choices
  return {
    flow: choices.flow,
    ...('draft' in source
      ? { content: source.draft }
      : source.revision !== undefined
        ? { revision: source.revision }
        : {}),
    ...(target.distributionId ? { distributionId: target.distributionId } : {}),
    ...(target.datasetId ? { datasetId: target.datasetId } : {}),
    ...(choices.untilStep ? { untilStep: choices.untilStep } : {}),
    ...(choices.reuseFrom ? { reuseFrom: choices.reuseFrom } : {}),
    ...(choices.reuseFrom && choices.rerunSteps?.length
      ? { rerunSteps: choices.rerunSteps }
      : {}),
    ...(choices.params ? { params: choices.params } : {}),
    ...(Object.keys(choices.scripts).length
      ? { scripts: choices.scripts }
      : {}),
    dryRun: choices.dryRun,
  }
}

// A run that writes needs stored revisions only: no draft flow and no script draft.
export function mustBeDryRun(
  source: TestRunChoices['source'],
  scripts: Record<string, ScriptOverride>,
): boolean {
  return (
    'draft' in source ||
    Object.values(scripts).some((override) => override.content !== undefined)
  )
}
