import {
  cycleName,
  loadFlow,
  locate,
  scanUses,
  useRefs,
  STEP_ID_PATTERN,
  ENHANCEMENT_USES,
  RUN_OUTCOMES,
  SLICE_WRITERS,
  parseTemplate,
  templateRefs,
  SLICES,
  MAX_STEPS,
  MAX_FOREACH_NAME,
  IDENT_PATTERN,
  REFERENCE_ROOTS,
  BOUNDS,
  exactRef,
  type FlowDoc,
} from '../../src/flowdoc/index.ts'
import { isMap, isNode, isScalar } from 'yaml'
import { parsePath } from '../../src/components/pipelines/forms/problems.ts'
import type {
  FlowValidation,
  StepType,
  ValidationProblem,
} from '../../src/composables/engine-types.ts'

// The rules of the engine's flow validator that the editor depends on, applied to the YAML text
// the way the backend does: every problem at once, each with its line. It is not the full set
// (parameter types, conditions and bounds are left to the engine), but it answers like the
// engine for the mistakes a person makes while drawing: syntax, structure, step types and their
// required inputs, references, `after` and cycles.

const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const targets = ['distribution', 'dataset', 'catalog']
const kinds = ['builtin', 'go', 'script']
const topLevel = [
  'format',
  'name',
  'description',
  'target',
  'slice',
  'on',
  'concurrency',
  'params',
  'steps',
  'layout',
]
const stepKeys = [
  'id',
  'name',
  'kind',
  'uses',
  'with',
  'after',
  'forEach',
  'when',
  'stopIf',
  'finally',
  'outputs',
  'retry',
  'timeoutSeconds',
  'resources',
]
const runFields = ['id', 'force', 'mode', 'trigger']
const distributionFields = [
  'id',
  'accessURL',
  'standard',
  'entity',
  'nature',
  'lifecycle',
  'mediaType',
]

type Loose = Record<string, unknown>

const isObject = (value: unknown): value is Loose =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export interface Registry {
  stepTypes: StepType[]
  scripts: string[]
}

function found(
  flow: FlowDoc,
  path: string,
  message: string,
  key = false,
): ValidationProblem {
  const place = (key && locateKey(flow, path)) || locatePath(flow, path)
  return {
    path,
    message,
    ...(place ? { line: place.line, column: place.column } : {}),
  }
}

function locatePath(flow: FlowDoc, path: string) {
  const segments = parsePath(path)
  for (let length = segments.length; length > 0; length--) {
    const place = locate(flow, segments.slice(0, length))
    if (place) return place
  }
  return null
}

// Where the key of the last path segment sits, which is where a problem about the key points.
function locateKey(flow: FlowDoc, path: string) {
  const segments = parsePath(path)
  const last = segments[segments.length - 1]
  if (typeof last !== 'string') return null
  const parent = flow.document.getIn(segments.slice(0, -1), true)
  if (!isMap(parent)) return null
  const pair = parent.items.find(
    (item) => isScalar(item.key) && item.key.value === last,
  )
  const range = isNode(pair?.key) ? pair.key.range : null
  if (!range) return null
  const position = flow.lines.linePos(range[0])
  return { line: position.line, column: position.col }
}

function structure(
  flow: FlowDoc,
  definition: Loose,
  problems: ValidationProblem[],
) {
  const add = (path: string, message: string) =>
    problems.push(found(flow, path, message))
  if (definition.format === undefined)
    add('format', 'missing required field "format"')
  else if (definition.format !== 1)
    add('format', `format must be 1, found ${String(definition.format)}`)
  if (typeof definition.name !== 'string' || definition.name === '')
    add('name', 'missing required field "name"')
  else if (!slug.test(definition.name))
    add('name', `name "${definition.name}" is not a kebab-case slug`)
  if (!targets.includes(String(definition.target)))
    add(
      'target',
      `target must be one of ${targets.join(', ')}, found ${JSON.stringify(definition.target ?? null)}`,
    )
  if (
    definition.slice !== undefined &&
    !SLICES.includes(String(definition.slice) as never)
  )
    add(
      'slice',
      `slice must be one of ${SLICES.join(', ')}, found ${JSON.stringify(definition.slice)}`,
    )
  if (definition.layout !== undefined && !isObject(definition.layout))
    add('layout', 'layout must be a mapping')
  for (const key of Object.keys(definition))
    if (!topLevel.includes(key))
      problems.push(found(flow, key, `unknown field "${key}"`, true))
}

function stepShape(
  flow: FlowDoc,
  steps: unknown[],
  registry: Registry,
  owner: { name: string; slice: string },
  problems: ValidationProblem[],
) {
  const seen = new Map<string, number>()
  steps.forEach((step, index) => {
    const base = `steps[${index}]`
    const add = (path: string, message: string) =>
      problems.push(found(flow, path, message))
    if (!isObject(step)) return add(base, 'expected a mapping')
    for (const key of Object.keys(step))
      if (!stepKeys.includes(key))
        problems.push(
          found(flow, `${base}.${key}`, `unknown field "${key}"`, true),
        )
    const id = step.id
    if (typeof id !== 'string' || id === '')
      add(base, 'missing required field "id"')
    else if (!STEP_ID_PATTERN.test(id))
      add(
        `${base}.id`,
        `id "${id}" is not a lower-case kebab-case identifier starting with a letter`,
      )
    else if (seen.has(id))
      problems.push(
        found(
          flow,
          `${base}.id`,
          `step id "${id}" is already used at steps[${seen.get(id)}]`,
          true,
        ),
      )
    else seen.set(id, index)
    if (!kinds.includes(String(step.kind)))
      add(
        `${base}.kind`,
        `kind must be one of ${kinds.join(', ')}, found ${JSON.stringify(step.kind ?? null)}`,
      )
    else stepType(flow, step, base, registry, owner, problems)
    if (step.finally === true && step.stopIf !== undefined)
      problems.push(
        found(
          flow,
          `${base}.stopIf`,
          'a finally step runs after the run has ended and cannot have stopIf',
          true,
        ),
      )
    if (step.finally === true && step.forEach !== undefined)
      problems.push(
        found(
          flow,
          `${base}.forEach`,
          'a finally step runs once, after the run has ended, and cannot have forEach',
          true,
        ),
      )
    if (step.forEach !== undefined)
      forEachShape(flow, step.forEach, base, problems)
  })
}

function describe(value: unknown): string {
  if (value === null || value === undefined) return 'null'
  if (typeof value === 'string') return 'a string'
  if (typeof value === 'number') return 'a number'
  if (typeof value === 'boolean') return 'a boolean'
  return Array.isArray(value) ? 'a list' : 'a mapping'
}

const forEachKeys = ['items', 'as', 'maxParallel', 'maxItems']

// The entry name a forEach step gives its `with` and `when`, when it is a usable one.
function itemName(step: unknown): string | undefined {
  if (!isObject(step) || !isObject(step.forEach)) return undefined
  const name = step.forEach.as
  return typeof name === 'string' &&
    IDENT_PATTERN.test(name) &&
    [...name].length <= MAX_FOREACH_NAME
    ? name
    : undefined
}

function forEachShape(
  flow: FlowDoc,
  value: unknown,
  base: string,
  problems: ValidationProblem[],
) {
  const path = `${base}.forEach`
  const add = (at: string, message: string) =>
    problems.push(found(flow, at, message))
  if (!isObject(value))
    return add(path, `expected a mapping, found ${describe(value)}`)
  for (const key of Object.keys(value))
    if (!forEachKeys.includes(key))
      problems.push(
        found(flow, `${path}.${key}`, `unknown field "${key}"`, true),
      )
  for (const key of ['items', 'as'])
    if (value[key] === undefined) add(path, `missing required field "${key}"`)
  if (value.items !== undefined) {
    if (typeof value.items !== 'string')
      add(
        `${path}.items`,
        `items must be a string, found ${describe(value.items)}`,
      )
    else if (value.items.trim() === '')
      add(`${path}.items`, 'items must not be empty')
  }
  const name = value.as
  if (name !== undefined) {
    if (typeof name !== 'string')
      add(`${path}.as`, `as must be a string, found ${describe(name)}`)
    else if (!IDENT_PATTERN.test(name))
      add(
        `${path}.as`,
        `as ${JSON.stringify(name)} is not a name that starts with a letter and uses letters, digits and underscores`,
      )
    else if ([...name].length > MAX_FOREACH_NAME)
      add(`${path}.as`, `as is longer than ${MAX_FOREACH_NAME} characters`)
    else if ((REFERENCE_ROOTS as readonly string[]).includes(name))
      add(`${path}.as`, `as "${name}" is a reference root; choose another name`)
  }
  for (const [key, bounds] of [
    ['maxParallel', BOUNDS.forEachMaxParallel],
    ['maxItems', BOUNDS.forEachMaxItems],
  ] as const) {
    const number = value[key]
    if (number === undefined) continue
    if (typeof number !== 'number' || !Number.isInteger(number))
      add(
        `${path}.${key}`,
        `${key} must be an integer, found ${describe(number)}`,
      )
    else if (number < bounds.min || number > bounds.max)
      add(
        `${path}.${key}`,
        `${key} must be between ${bounds.min} and ${bounds.max}, found ${number}`,
      )
  }
}

// A run resolves one revision per script, so every step names a script the same way.
function scriptForms(
  flow: FlowDoc,
  steps: unknown[],
  problems: ValidationProblem[],
) {
  const first = new Map<string, { uses: string; index: number }>()
  steps.forEach((step, index) => {
    if (!isObject(step) || step.kind !== 'script') return
    if (typeof step.uses !== 'string') return
    const cut = step.uses.indexOf('@')
    const name = cut < 0 ? step.uses : step.uses.slice(0, cut)
    const pin = cut < 0 ? undefined : step.uses.slice(cut + 1)
    if (name === '' || (pin !== undefined && !/^\+?0*[1-9]\d*$/.test(pin)))
      return
    const earlier = first.get(name)
    if (earlier === undefined) first.set(name, { uses: step.uses, index })
    else if (earlier.uses !== step.uses)
      problems.push(
        found(
          flow,
          `steps[${index}].uses`,
          `script ${name} is used as "${step.uses}" here and as "${earlier.uses}" at steps[${earlier.index}].uses; a run resolves one revision per script, so name it the same way in every step`,
        ),
      )
  })
}

function stepType(
  flow: FlowDoc,
  step: Loose,
  base: string,
  registry: Registry,
  owner: { name: string; slice: string },
  problems: ValidationProblem[],
) {
  const add = (path: string, message: string) =>
    problems.push(found(flow, path, message))
  const uses = typeof step.uses === 'string' ? step.uses : ''
  if (!uses) return add(base, 'missing required field "uses"')
  if (step.kind === 'script') {
    const script = uses.split('@')[0]!
    if (!registry.scripts.includes(script))
      add(`${base}.uses`, `unknown script ${script}`)
    return
  }
  const type = registry.stepTypes.find((item) => item.uses === uses)
  if (!type) return add(`${base}.uses`, `unknown step type ${uses}`)
  const given = isObject(step.with) ? step.with : {}
  for (const [name, port] of Object.entries(type.inputs))
    if (port.required && given[name] === undefined)
      add(base, `step type ${uses} needs input "${name}"`)
  for (const [name, value] of Object.entries(given)) {
    if (!(name in type.inputs))
      problems.push(
        found(
          flow,
          `${base}.with.${name}`,
          `step type ${uses} has no input "${name}"`,
          true,
        ),
      )
    else if (value === null && type.inputs[name]!.required)
      add(
        `${base}.with.${name}`,
        `input "${name}" is required and cannot be null`,
      )
  }
  sliceInput(flow, step, base, given, owner, problems)
}

function literalText(value: unknown): string | null {
  if (typeof value !== 'string') return null
  try {
    return templateRefs(parseTemplate(value)).length === 0 ? value : null
  } catch {
    return null
  }
}

function sliceInput(
  flow: FlowDoc,
  step: Loose,
  base: string,
  given: Loose,
  owner: { name: string; slice: string },
  problems: ValidationProblem[],
) {
  const uses = String(step.uses)
  const text = literalText(given.slice)
  if (!SLICE_WRITERS.includes(uses) || text === null) return
  const add = (path: string, message: string) =>
    problems.push(found(flow, path, message))
  if (text === 'fetch')
    add(
      `${base}.with.slice`,
      `the fetch slice is written by the fetch.* steps themselves; ${uses} may not write it`,
    )
  else if (text !== owner.slice)
    add(
      `${base}.with.slice`,
      `flow ${owner.name} owns the "${owner.slice}" slice and may not write the "${text}" slice; declare \`slice: ${text}\` on the flow to write it`,
    )
  else if (uses === ENHANCEMENT_USES && step.finally !== true)
    add(
      `${base}.uses`,
      `${ENHANCEMENT_USES} writes the flow's own "${owner.slice}" slice and must be a finally step (finally: true), so a failed run is recorded in it`,
    )
}

function conditionOperands(
  flow: FlowDoc,
  steps: unknown[],
  problems: ValidationProblem[],
) {
  steps.forEach((step, index) => {
    if (!isObject(step)) return
    for (const list of ['when', 'stopIf']) {
      const conditions = step[list]
      if (!Array.isArray(conditions)) continue
      conditions.forEach((condition, position) => {
        if (!isObject(condition) || condition.field !== 'run.outcome') return
        const base = `steps[${index}].${list}[${position}]`
        const check = (value: unknown, path: string) => {
          if (
            typeof value === 'string' &&
            !RUN_OUTCOMES.some((o) => o === value)
          )
            problems.push(
              found(
                flow,
                path,
                `"${value}" is not a run outcome; use ${RUN_OUTCOMES.join(', ')}`,
              ),
            )
        }
        for (const operator of ['equals', 'notEquals'])
          check(condition[operator], `${base}.${operator}`)
        for (const operator of ['in', 'notIn']) {
          const values = condition[operator]
          if (Array.isArray(values))
            values.forEach((value, i) =>
              check(value, `${base}.${operator}[${i}]`),
            )
        }
      })
    }
  })
}

interface RefContext {
  flow: FlowDoc
  definition: Loose
  registry: Registry
  steps: unknown[]
  byId: Map<string, Loose>
  params: Loose
  problems: ValidationProblem[]
}

const article = (type: string) =>
  type === ''
    ? 'a value of unknown type'
    : `${'aeiou'.includes(type[0]!) ? 'an' : 'a'} ${type}`

const assignable = (have: string, want: string) =>
  have === '' ||
  want === '' ||
  have === want ||
  (have === 'integer' && want === 'number')

// The type of a step's output as a reference sees it: every output of a forEach step is a list.
function outputType(target: Loose, name: string, registry: Registry) {
  let type: string | undefined
  if (target.kind === 'script') {
    const declared = isObject(target.outputs) ? target.outputs[name] : undefined
    type =
      isObject(declared) && typeof declared.type === 'string'
        ? declared.type
        : undefined
  } else {
    type = registry.stepTypes.find((item) => item.uses === target.uses)
      ?.outputs[name]?.type
  }
  return target.forEach !== undefined && type !== undefined
    ? 'list'
    : (type ?? '')
}

// Checks one reference the way the engine resolves it. `type` is '' when only known at run time;
// `ok` is false when a problem was reported.
function checkRef(
  ctx: RefContext,
  ref: { parts: string[] },
  use: ReturnType<typeof scanUses>[number],
  item: string | undefined,
): { ok: boolean; type: string } {
  const { flow, definition, registry, steps, byId, params } = ctx
  const [root, second, third, fourth] = ref.parts
  const text = `\${${ref.parts.join('.')}}`
  const fail = (message: string) => {
    problems.push(found(flow, use.path, message))
    return { ok: false, type: '' }
  }
  const problems = ctx.problems
  const target = definition.target
  if (item !== undefined && root === item && use.kind !== 'stopIf')
    return { ok: true, type: '' }
  if (root === 'run' && ref.parts.length === 2 && second === 'outcome') {
    const owner = steps[use.step]
    if (use.kind === 'when' && isObject(owner) && owner.finally === true)
      return { ok: true, type: 'string' }
    return fail(
      '${run.outcome} is only available in the when of a finally step',
    )
  }
  if (root === 'run') {
    if (ref.parts.length !== 2 || !runFields.includes(second ?? ''))
      return fail(
        `${text} is not a run field; use run.id, run.force, run.mode or run.trigger`,
      )
    return { ok: true, type: second === 'force' ? 'boolean' : 'string' }
  }
  if (root === 'distribution') {
    if (target !== undefined && target !== 'distribution')
      return fail(`${text}: a ${String(target)} flow has no distribution`)
    if (ref.parts.length !== 2 || !distributionFields.includes(second ?? ''))
      return fail(
        `${text} is not a distribution field; use ${distributionFields.slice(0, -1).join(', ')} or ${distributionFields[distributionFields.length - 1]}`,
      )
    return { ok: true, type: 'string' }
  }
  if (root === 'dataset') {
    if (target === 'catalog')
      return fail(`${text}: a catalog flow has no dataset`)
    if (ref.parts.length !== 2 || second !== 'id')
      return fail(`${text} is not a dataset field; use dataset.id`)
    return { ok: true, type: 'string' }
  }
  if (root === 'params') {
    if (ref.parts.length < 2) return fail('${params} needs a param name')
    const spec = params[second ?? '']
    if (spec === undefined) return fail(`param "${second}" is not declared`)
    const type =
      isObject(spec) && typeof spec.type === 'string' ? spec.type : ''
    if (ref.parts.length > 2) {
      if (type !== '' && type !== 'object')
        return fail(
          `${text}: param ${second} is ${article(type)} and has no fields`,
        )
      return { ok: true, type: '' }
    }
    return { ok: true, type }
  }
  if (root !== 'steps')
    return fail(
      item !== undefined && use.kind !== 'stopIf'
        ? `unknown reference ${text}; start with distribution, dataset, params, run, steps or ${item}`
        : `unknown reference ${text}; start with distribution, dataset, params, run or steps`,
    )
  if (third !== 'outputs' || !fourth)
    return fail(`${text}: a step output is written steps.<id>.outputs.<name>`)
  const owner = byId.get(second ?? '')
  if (!owner) return fail(`${text} refers to unknown step "${second}"`)
  const known =
    owner.kind === 'script'
      ? isObject(owner.outputs)
        ? Object.keys(owner.outputs)
        : []
      : Object.keys(
          registry.stepTypes.find((entry) => entry.uses === owner.uses)
            ?.outputs ?? {},
        )
  // The editor tolerates a script that declares no outputs, which the engine refuses elsewhere.
  const typed =
    owner.kind === 'script'
      ? isObject(owner.outputs)
      : registry.stepTypes.some((entry) => entry.uses === owner.uses)
  if (typed && !known.includes(fourth))
    return fail(
      `step ${second} has no output "${fourth}"; it has: ${[...known].sort().join(', ')}`,
    )
  const type = outputType(owner, fourth, registry)
  if (ref.parts.length > 4) {
    if (type !== '' && type !== 'object')
      return fail(
        `${text}: output ${fourth} of step ${second} is ${article(type)} and has no fields`,
      )
    return { ok: true, type: '' }
  }
  return { ok: true, type }
}

const scalars = ['string', 'integer', 'number', 'boolean']

// The type checks of a `with` input that is a reference or text around references.
function checkWith(
  ctx: RefContext,
  use: ReturnType<typeof scanUses>[number],
  item: string | undefined,
) {
  let template
  try {
    template = parseTemplate(use.value)
  } catch (error) {
    ctx.problems.push(found(ctx.flow, use.path, (error as Error).message))
    return
  }
  const refs = templateRefs(template)
  if (refs.length === 0) return
  const step = ctx.steps[use.step]
  const type = isObject(step)
    ? ctx.registry.stepTypes.find((entry) => entry.uses === step.uses)
    : undefined
  const want = use.top && type ? (type.inputs[use.input]?.type ?? '') : ''
  const exact = exactRef(use.value)
  if (exact) {
    const answer = checkRef(ctx, exact, use, item)
    if (answer.ok && use.top && want !== '' && !assignable(answer.type, want))
      ctx.problems.push(
        found(
          ctx.flow,
          use.path,
          `input "${use.input}" takes ${article(want)}, but \${${exact.parts.join('.')}} is ${article(answer.type)}`,
        ),
      )
    return
  }
  for (const ref of refs) {
    const answer = checkRef(ctx, ref, use, item)
    if (answer.ok && answer.type !== '' && !scalars.includes(answer.type))
      ctx.problems.push(
        found(
          ctx.flow,
          use.path,
          `only scalars can be interpolated into text; \${${ref.parts.join('.')}} is ${article(answer.type)}`,
        ),
      )
  }
  if (use.top && want !== '' && want !== 'string')
    ctx.problems.push(
      found(
        ctx.flow,
        use.path,
        `input "${use.input}" takes ${article(want)}, but a string with references is text`,
      ),
    )
}

// The list a forEach step fans out over: exactly one reference, and it must be a list.
function checkItems(ctx: RefContext, use: ReturnType<typeof scanUses>[number]) {
  let template
  try {
    template = parseTemplate(use.value)
  } catch (error) {
    ctx.problems.push(found(ctx.flow, use.path, (error as Error).message))
    return
  }
  const exact = exactRef(use.value)
  if (!exact || templateRefs(template).length !== 1) {
    ctx.problems.push(
      found(
        ctx.flow,
        use.path,
        `forEach items must be exactly one reference to a list, such as \${steps.discover.outputs.feeds}; found ${JSON.stringify(use.value)}`,
      ),
    )
    return
  }
  const answer = checkRef(ctx, exact, use, undefined)
  if (answer.ok && !assignable(answer.type, 'list'))
    ctx.problems.push(
      found(
        ctx.flow,
        use.path,
        `forEach items must be a list, but \${${exact.parts.join('.')}} is ${article(answer.type)}`,
      ),
    )
}

function references(
  flow: FlowDoc,
  definition: Loose,
  registry: Registry,
  problems: ValidationProblem[],
) {
  const steps = Array.isArray(definition.steps) ? definition.steps : []
  const byId = new Map<string, Loose>()
  for (const step of steps)
    if (isObject(step) && typeof step.id === 'string') byId.set(step.id, step)
  const ctx: RefContext = {
    flow,
    definition,
    registry,
    steps,
    byId,
    params: isObject(definition.params) ? definition.params : {},
    problems,
  }
  for (const use of scanUses(definition)) {
    const item = itemName(steps[use.step])
    if (use.kind === 'items') checkItems(ctx, use)
    else if (use.kind === 'with') checkWith(ctx, use, item)
    else for (const ref of useRefs(use)) checkRef(ctx, ref, use, item)
  }
  conditionOperands(flow, steps, problems)
  for (const edge of flow.graph.edges)
    if (flow.graph.isFinally(edge.from) && !flow.graph.isFinally(edge.to))
      problems.push(
        found(
          flow,
          edge.path,
          `step ${edge.to} depends on finally step ${edge.from}; only finally steps may`,
        ),
      )
  steps.forEach((step, index) => {
    if (!isObject(step) || !Array.isArray(step.after)) return
    step.after.forEach((name, position) => {
      if (typeof name === 'string' && !byId.has(name))
        problems.push(
          found(
            flow,
            `steps[${index}].after[${position}]`,
            `after names unknown step "${name}"`,
          ),
        )
    })
  })
}

// The engine's order: by line, column, path and message, each problem once.
function sortProblems(problems: ValidationProblem[]): ValidationProblem[] {
  const seen = new Set<string>()
  const unique = problems.filter((item) => {
    const key = `${item.path}\u0000${item.message}\u0000${item.line ?? 0}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const text = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
  return unique.sort(
    (x, y) =>
      (x.line ?? 0) - (y.line ?? 0) ||
      (x.column ?? 0) - (y.column ?? 0) ||
      text(x.path, y.path) ||
      text(x.message, y.message),
  )
}

export function validateFlowYaml(
  text: string,
  registry: Registry,
): FlowValidation {
  const flow = loadFlow(text)
  const problems: ValidationProblem[] = []
  for (const syntax of flow.syntaxProblems)
    problems.push({
      path: '',
      line: syntax.line,
      column: syntax.column,
      message: syntax.message,
    })
  if (problems.length) return { valid: false, problems }
  if (flow.unsupported) {
    problems.push(found(flow, '', 'YAML anchors and aliases are not allowed'))
    return { valid: false, problems }
  }
  const definition = flow.definition
  if (!definition) {
    problems.push({ path: '', line: 1, message: 'expected a mapping' })
    return { valid: false, problems }
  }
  structure(flow, definition, problems)
  const steps = definition.steps
  if (!Array.isArray(steps) || steps.length === 0)
    problems.push(found(flow, 'steps', 'a flow needs at least one step'))
  else if (steps.length > MAX_STEPS)
    problems.push(found(flow, 'steps', `a flow has at most ${MAX_STEPS} steps`))
  else {
    const name = typeof definition.name === 'string' ? definition.name : ''
    const slice = typeof definition.slice === 'string' ? definition.slice : name
    stepShape(flow, steps, registry, { name, slice }, problems)
    scriptForms(flow, steps, problems)
    references(flow, definition, registry, problems)
    for (const cycle of flow.graph.cycles)
      problems.push(found(flow, cycle.edge.path, cycleName(cycle)))
  }
  const ordered = sortProblems(problems)
  return {
    valid: ordered.length === 0,
    problems: ordered,
    definition: definition as FlowValidation['definition'],
    ...(flow.graph.order
      ? {
          graph: {
            edges: flow.graph.edges.map((edge) => ({
              from: edge.from,
              to: edge.to,
              ...(edge.via ? { via: edge.via } : {}),
            })),
          },
        }
      : {}),
  }
}
