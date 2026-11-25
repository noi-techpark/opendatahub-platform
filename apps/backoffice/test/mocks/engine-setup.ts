import { http, HttpResponse, type HttpHandler } from 'msw'
import { actorOf, guard, paged, problem, typedProblem } from './engine-guard.ts'
import { validateFlowYaml } from './flow-validation.ts'
import { buildCatalog } from './fixtures.ts'
import { mockStepTypes } from './step-types.ts'
import { loadFlow } from '../../src/flowdoc/index.ts'
import { scriptsUsed } from '../../src/components/pipelines/testrun/requests.ts'
import { bindingRank } from '../../src/components/pipelines/bindings/bindings.ts'
import type {
  Binding,
  BindingChange,
  BindingInput,
  BindingRun,
  EffectiveFlow,
  Flow,
  FlowDefinition,
  FlowRevision,
  Pause,
  RevisionSummary,
  RunRef,
  ActivateRequest,
  Script,
  ScriptRevision,
  ScriptRevisionInput,
  ValidationProblem,
} from '../../src/composables/engine-types.ts'

// Mocks of flows, scripts, bindings and pauses. The resolution of bindings mirrors
// PLAN §6.1 so the backoffice shows what the engine would answer.

const catalog = buildCatalog().distributions

const now = () => Date.now()
const iso = (milliseconds: number) =>
  new Date(milliseconds).toISOString().replace(/\.\d+Z$/, 'Z')
const daysAgo = (days: number) => iso(now() - days * 86_400_000)

function sha(text: string) {
  let hash = 0x811c9dc5
  const out: string[] = []
  for (let round = 0; round < 8; round++) {
    for (const char of `${round}:${text}`) {
      hash ^= char.charCodeAt(0)
      hash = Math.imul(hash, 0x01000193) >>> 0
    }
    out.push(hash.toString(16).padStart(8, '0'))
  }
  return out.join('')
}

const contentYaml = (revision: number) => `format: 1
name: content
description: Crawl a content API endpoint, extract record geometry and schema, write the content slice.
target: distribution
params:
  pageSize:
    type: integer
    default: ${revision >= 7 ? 200 : 100}
    description: Records per content API page.
  sources:
    type: list
    default: [Geo, GpsInfo, LatLon]
    enum: [Geo, GpsInfo, LatLon]
    description: Geometry sources tried per record, first match wins.
  language:
    type: string
    default: en
    enum: [en, it, de]
    description: Language of the record texts requested from the API.
  withTiles:
    type: boolean
    default: true
    description: Stream the geometry to the tile service.
  headers:
    type: object
    default: {}
    description: Extra request headers for the content API.
steps:
  - id: fetch
    kind: builtin
    uses: fetch.crawl
    with: {url: "\${distribution.accessURL}", pageSize: "\${params.pageSize}"}
  - id: geometry
    kind: script
    uses: content.geometry
    with: {records: "\${steps.fetch.outputs.records}"}
  - id: tiles
${
  revision >= 8
    ? `    when:
      field: distribution.nature
      notIn: [realtime]
`
    : ''
}    kind: builtin
    uses: geo.ingest
    with: {features: "\${steps.geometry.outputs.features}"}
  - id: write
    kind: builtin
    finally: true
    uses: write.enhancement
    with: {records: "\${steps.fetch.outputs.records}"}
`

const probeYaml = (revision: number) => `format: 1
name: probe
description: Check that a distribution answers.
target: distribution
params:
  method:
    type: string
    default: ${revision >= 2 ? 'HEAD' : 'GET'}
    enum: [HEAD, GET]
    description: HTTP method of the probe request.
  timeoutSeconds:
    type: integer
    default: 10
    description: Seconds to wait for an answer.
steps:
  - id: probe
    kind: builtin
    uses: probe.http
    with: {url: "\${distribution.accessURL}", method: "\${params.method}"}
`

const timeseriesYaml = `format: 1
name: timeseries
description: Read the station and type lists of a timeseries distribution and write the coverage.
target: distribution
on:
  - afterRun: {flows: [content]}
steps:
  - id: coverage
    kind: script
    uses: timeseries.coverage
    with: {stations: "\${distribution.accessURL}"}
`

const gbfsYaml = `format: 1
name: gbfs
description: Download the feeds a GBFS source lists, read the stations and write the gbfs slice.
target: distribution
slice: gbfs
steps:
  - id: discover
    kind: builtin
    uses: gbfs.discover
    with: {url: "\${distribution.accessURL}"}
  - id: feed
    kind: builtin
    uses: fetch.download
    forEach: {items: "\${steps.discover.outputs.feeds}", as: feed, maxParallel: 4, maxItems: 30}
    with: {url: "\${feed.url}"}
    retry: {maxAttempts: 3, backoffSeconds: 60}
  - id: read
    kind: go
    uses: gbfs.read
    with:
      feeds: \${steps.discover.outputs.feeds}
      snapshots: \${steps.feed.outputs.snapshot}
  - id: write
    kind: builtin
    uses: catalog.enhancement
    finally: true
    with:
      slice: gbfs
      sourceVersion: \${steps.discover.outputs.discoveryVersion}
`

function definitionOf(content: string): FlowDefinition {
  const parsed = loadFlow(content).definition
  if (parsed && Array.isArray(parsed.steps))
    return parsed as unknown as FlowDefinition
  const params: NonNullable<FlowDefinition['params']> = {}
  const block = /\nparams:\n([\s\S]*?)\nsteps:/.exec(content)?.[1] ?? ''
  for (const chunk of block.split(/\n(?= {2}\w)/)) {
    const name = /^ {2}(\w+):/.exec(chunk)?.[1]
    const type = /type: (\w+)/.exec(chunk)?.[1]
    if (!name || !type) continue
    const spec: Record<string, unknown> = { type }
    const fallback = /default: (.+)/.exec(chunk)?.[1]
    if (fallback !== undefined) spec.default = yamlValue(fallback)
    const choices = /enum: (\[.*\])/.exec(chunk)?.[1]
    if (choices) spec.enum = yamlValue(choices)
    const text = /description: (.+)/.exec(chunk)?.[1]
    if (text) spec.description = text
    params[name] = spec as NonNullable<FlowDefinition['params']>[string]
  }
  return {
    format: 1,
    name: /name: (.+)/.exec(content)![1]!,
    target: 'distribution',
    ...(Object.keys(params).length ? { params } : {}),
    steps: [{ id: 'first', kind: 'builtin', uses: 'probe.http' }],
  } as FlowDefinition
}

function yamlValue(text: string): unknown {
  const value = text.trim()
  if (value === '{}') return {}
  if (value.startsWith('['))
    return value
      .slice(1, -1)
      .split(',')
      .map((item) => yamlValue(item))
  if (value === 'true') return true
  if (value === 'false') return false
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value)
  return value
}

interface FlowRecord {
  name: string
  base: number
  active: number
  revisions: {
    content: string
    message: string
    days: number
    author?: string
  }[]
}

interface ScriptRecord {
  name: string
  description: string
  active: number
  // Flows of the deployment this mock does not carry that run the script too.
  alsoUsedBy?: string[]
  revisions: {
    content: string
    message: string
    days: number
    author?: string
  }[]
}

const geometrySource = (
  revision: number,
) => `"""One GeoJSONSeq feature per content record position."""
from opendatahub_flow import step

@step
def geometry(records):
    for record in records:
        lon, lat = position(record${revision >= 2 ? ', prefer="GpsInfo"' : ''})
        yield {"type": "Point", "coordinates": ${revision >= 4 ? '[round(lon, 6), round(lat, 6)]' : '[lon, lat]'}}
`

const coverageSource = (
  revision: number,
) => `"""Coverage of a timeseries distribution."""
from opendatahub_flow import step

@step
def coverage(stations):
    return {"stations": len(stations)${revision >= 2 ? ', "types": len({s.type for s in stations})' : ''}}
`

function flowRecords(): FlowRecord[] {
  return [
    {
      name: 'content',
      base: 6,
      active: 7,
      revisions: [
        {
          content: contentYaml(6),
          message: 'First content flow',
          days: 9,
        },
        {
          content: contentYaml(7),
          message: 'Geometry sources as a parameter',
          days: 1,
        },
        {
          content: contentYaml(8),
          message: 'Skip tiles for realtime distributions',
          days: 0.2,
        },
      ],
    },
    {
      name: 'probe',
      base: 1,
      active: 2,
      revisions: [
        {
          content: probeYaml(1),
          message: 'Probe with GET',
          days: 5,
        },
        {
          content: probeYaml(2),
          message: 'Probe with HEAD first',
          days: 0.5,
        },
      ],
    },
    {
      name: 'gbfs',
      base: 1,
      active: 1,
      revisions: [
        {
          content: gbfsYaml,
          message: 'One download per feed',
          days: 2,
        },
      ],
    },
    {
      name: 'timeseries',
      base: 1,
      active: 1,
      revisions: [
        {
          content: timeseriesYaml,
          message: 'Coverage as a script',
          days: 3,
        },
      ],
    },
  ]
}

function scriptRecords(): ScriptRecord[] {
  return [
    {
      name: 'content.geometry',
      description: 'One GeoJSONSeq feature per content record position.',
      active: 4,
      revisions: [1, 2, 3, 4].map((revision) => ({
        content: geometrySource(revision),
        message: [
          'Positions from Geo',
          'GpsInfo before Geo',
          'Keep records without a position out',
          'Round to six decimals',
        ][revision - 1]!,
        days: 12 - revision * 3,
      })),
    },
    {
      name: 'timeseries.coverage',
      description: 'Coverage of a timeseries distribution.',
      active: 2,
      alsoUsedBy: ['coverage-backfill'],
      revisions: [1, 2].map((revision) => ({
        content: coverageSource(revision),
        message: revision === 1 ? 'Count stations' : 'Count station types too',
        days: 6 - revision * 2,
      })),
    },
  ]
}

function bindingSeed(
  id: string,
  rest: Omit<
    Binding,
    | 'id'
    | 'params'
    | 'enabled'
    | 'version'
    | 'writtenBy'
    | 'writerKind'
    | 'writtenAt'
  > &
    Partial<Binding>,
): Binding {
  return {
    id,
    params: {},
    enabled: true,
    version: 1,
    writtenBy: 'alice',
    writerKind: 'human',
    writtenAt: daysAgo(2),
    ...rest,
  }
}

function bindingSeeds(): Binding[] {
  return [
    bindingSeed('rule.content.opendatahub-content.any', {
      scope: 'rule',
      flow: 'content',
      match: { standard: 'opendatahub-content' },
      schedule: { everySeconds: 86_400 },
    }),
    bindingSeed('rule.content.opendatahub-content.static', {
      scope: 'rule',
      flow: 'content',
      match: { standard: 'opendatahub-content', nature: 'static' },
      params: { pageSize: 100 },
      schedule: { everySeconds: 86_400 },
    }),
    bindingSeed('rule.probe.any.any', {
      scope: 'rule',
      flow: 'probe',
      match: {},
      schedule: { everySeconds: 900 },
    }),
    bindingSeed('rule.timeseries.opendatahub-timeseries.realtime', {
      scope: 'rule',
      flow: 'timeseries',
      match: { standard: 'opendatahub-timeseries', nature: 'realtime' },
      schedule: { everySeconds: 3_600 },
    }),
    bindingSeed('distribution.content.museums.pois', {
      scope: 'distribution',
      flow: 'content',
      distributionId: 'museums.pois',
      params: { sources: ['GpsInfo', 'Geo', 'LatLon'] },
      schedule: { everySeconds: 21_600 },
      pinnedRevision: 6,
      scriptPins: { 'content.geometry': 3 },
      version: 3,
    }),
    bindingSeed('distribution.probe.sta-public-transport.netex', {
      scope: 'distribution',
      flow: 'probe',
      distributionId: 'sta-public-transport.netex',
      schedule: null,
      enabled: false,
    }),
    bindingSeed('distribution.timeseries.ghost.dist', {
      scope: 'distribution',
      flow: 'timeseries',
      distributionId: 'ghost.dist',
      schedule: null,
      orphan: true,
    }),
  ]
}

export interface SetupDeps {
  pauses: () => Pause[]
  lastRun: (flow: string, distributionId: string) => RunRef | undefined
}

let flows: FlowRecord[] = flowRecords()
let scripts: ScriptRecord[] = scriptRecords()
let bindings: Binding[] = bindingSeeds()
let history = new Map<string, BindingChange[]>()

// Whether a flow exists and has no active revision: nothing is scheduled, followed or run by hand.
export function isInactive(name: string) {
  const record = flows.find((entry) => entry.name === name)
  return record !== undefined && !record.active
}

// The YAML of a stored revision (the active one when none is named), for the mocked runs.
export function storedFlow(name: string, revision?: number) {
  const record = flows.find((entry) => entry.name === name)
  if (!record) return undefined
  const number = revision ?? (record.active || newest(record))
  const item = record.revisions[number - record.base]
  return item ? { revision: number, content: item.content } : undefined
}

export function checkFlowDraft(content: string) {
  return validateFlowYaml(content, registry())
}

export function resetSetupMocks() {
  flows = flowRecords()
  scripts = scriptRecords()
  bindings = bindingSeeds()
  history = new Map()
}

function flowRevision(record: FlowRecord, revision: number): FlowRevision {
  const item = record.revisions[revision - record.base]!
  return {
    flow: record.name,
    revision,
    sha256: sha(item.content),
    content: item.content,
    definition: definitionOf(item.content),
    message: item.message,
    author: item.author ?? 'alice',
    writerKind: 'human',
    createdAt: daysAgo(item.days),
    active: record.active === revision,
    ...(revision > record.base ? { parentRevision: revision - 1 } : {}),
  }
}

function summary(revision: FlowRevision | ScriptRevision): RevisionSummary {
  return {
    revision: revision.revision,
    sha256: revision.sha256,
    message: revision.message,
    author: revision.author,
    writerKind: revision.writerKind,
    createdAt: revision.createdAt,
    active: revision.active,
    ...(revision.parentRevision
      ? { parentRevision: revision.parentRevision }
      : {}),
  }
}

function scriptRevision(
  record: ScriptRecord,
  revision: number,
): ScriptRevision {
  const item = record.revisions[revision - 1]!
  return {
    script: record.name,
    revision,
    sha256: sha(item.content),
    language: 'python',
    content: item.content,
    message: item.message,
    author: item.author ?? 'alice',
    writerKind: 'human',
    createdAt: daysAgo(item.days),
    active: record.active === revision,
    ...(revision > 1 ? { parentRevision: revision - 1 } : {}),
  }
}

const newest = (record: FlowRecord) => record.base + record.revisions.length - 1

function flowSummary(record: FlowRecord, paused: Pause[]): Flow {
  const prefix = `binding:`
  const active = flowRevision(record, record.active || newest(record))
  return {
    name: record.name,
    description: /description: (.+)/.exec(active.content)?.[1] ?? '',
    target: 'distribution',
    ...(record.active ? { activeRevision: record.active } : {}),
    latestRevision: record.base + record.revisions.length - 1,
    paused: paused.some(
      (pause) =>
        pause.key === 'global' ||
        (pause.key.startsWith(prefix) && pause.flow === record.name),
    ),
    updatedAt: active.createdAt,
    updatedBy: 'alice',
  }
}

function scriptSummary(record: ScriptRecord): Script {
  const latest = scriptRevision(record, record.revisions.length)
  return {
    name: record.name,
    language: 'python',
    description: record.description,
    ...(record.active ? { activeRevision: record.active } : {}),
    latestRevision: record.revisions.length,
    usedBy: flows
      .filter((flow) =>
        flow.active
          ? scriptsUsed(
              loadFlow(flow.revisions[flow.active - flow.base]!.content),
            ).some((use) => use.name === record.name)
          : false,
      )
      .map((flow) => flow.name)
      .concat(record.alsoUsedBy ?? []),
    updatedAt: latest.createdAt,
    updatedBy: latest.author,
  }
}

function lcs(a: string[], b: string[]) {
  const table = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  )
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      table[i]![j] =
        a[i] === b[j]
          ? table[i + 1]![j + 1]! + 1
          : Math.max(table[i + 1]![j]!, table[i]![j + 1]!)
  return table
}

function unified(
  label: string,
  from: number,
  to: number,
  older: string,
  newer: string,
) {
  const a = older.split('\n')
  const b = newer.split('\n')
  const table = lcs(a, b)
  const lines: string[] = []
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      lines.push(` ${a[i]}`)
      i++
      j++
    } else if (
      j < b.length &&
      (i === a.length || table[i]![j + 1]! >= table[i + 1]![j]!)
    ) {
      lines.push(`+${b[j]}`)
      j++
    } else {
      lines.push(`-${a[i]}`)
      i++
    }
  }
  return `--- ${label} r${from}\n+++ ${label} r${to}\n@@ -1,${a.length} +1,${b.length} @@\n${lines.join('\n')}\n`
}

const openers: Record<string, string> = { ')': '(', ']': '[', '}': '{' }
const blockKeywords =
  /^\s*(def|class|if|elif|else|for|while|try|except|finally|with)\b/

// A stand-in for Python's compile(): unclosed brackets and strings, unmatched closers and a
// missing colon after a block keyword, with the line and column Python would report.
export function checkPython(source: string): ValidationProblem[] {
  const problems: ValidationProblem[] = []
  const stack: { char: string; line: number; column: number }[] = []
  const lines = source.split('\n')
  let triple: { quote: string; line: number; column: number } | undefined
  lines.forEach((text, index) => {
    const line = index + 1
    let quote = ''
    let column = 0
    while (column < text.length) {
      const char = text[column]!
      const three = text.slice(column, column + 3)
      if (triple) {
        if (three === triple.quote) {
          triple = undefined
          column += 3
        } else column++
        continue
      }
      if (quote) {
        if (char === '\\') column++
        else if (char === quote) quote = ''
        column++
        continue
      }
      if (three === '"""' || three === "'''") {
        triple = { quote: three, line, column: column + 1 }
        column += 3
        continue
      }
      if (char === '"' || char === "'") quote = char
      else if (char === '#') break
      else if ('([{'.includes(char))
        stack.push({ char, line, column: column + 1 })
      else if (')]}'.includes(char)) {
        if (stack.pop()?.char !== openers[char])
          problems.push({
            path: 'content',
            line,
            column: column + 1,
            message: `SyntaxError: unmatched '${char}'`,
          })
      }
      column++
    }
    const code = text.replace(/#.*$/, '').trimEnd()
    if (
      !triple &&
      !stack.length &&
      blockKeywords.test(code) &&
      !code.endsWith(':') &&
      !code.endsWith('\\')
    )
      problems.push({
        path: 'content',
        line,
        column: code.length + 1,
        message: "SyntaxError: expected ':'",
      })
  })
  if (triple)
    problems.push({
      path: 'content',
      line: triple.line,
      column: triple.column,
      message: 'SyntaxError: unterminated triple-quoted string literal',
    })
  for (const open of stack)
    problems.push({
      path: 'content',
      line: open.line,
      column: open.column,
      message: `SyntaxError: '${open.char}' was never closed`,
    })
  return problems
}

function invalidScript(problems: ValidationProblem[]) {
  return HttpResponse.json(
    {
      type: 'https://opendatahub.com/problems/invalid-script',
      title: 'Invalid script',
      status: 422,
      detail: `${problems.length} ${problems.length === 1 ? 'problem' : 'problems'}`,
      problems,
    },
    {
      status: 422,
      headers: { 'Content-Type': 'application/problem+json' },
    },
  )
}

// Only the script's active revision changes; flows keep their revisions.
function activateScript(record: ScriptRecord, revision: number) {
  record.active = revision
}

function invalidFlow(problems: ValidationProblem[]) {
  return HttpResponse.json(
    {
      type: 'https://opendatahub.com/problems/invalid-flow',
      title: 'Invalid flow',
      status: 422,
      detail: `${problems.length} ${problems.length === 1 ? 'problem' : 'problems'}`,
      problems,
    },
    {
      status: 422,
      headers: { 'Content-Type': 'application/problem+json' },
    },
  )
}

const registry = () => ({
  stepTypes: mockStepTypes,
  scripts: scripts.map((script) => script.name),
})

function activateFlowRevision(record: FlowRecord, revision: number) {
  record.active = revision
}

// A binding that sets a param the revision no longer declares would fail its next run.
function bindingsBroken(record: FlowRecord, revision: number) {
  const declared = flowRevision(record, revision).definition?.params ?? {}
  return bindings
    .filter(
      (binding) =>
        binding.flow === record.name &&
        binding.enabled &&
        !binding.orphan &&
        !binding.pinnedRevision,
    )
    .flatMap((binding) =>
      Object.keys(binding.params ?? {})
        .filter((name) => !(name in declared))
        .map((name) => ({
          path: binding.id,
          message: `param ${name} is not declared by revision ${revision}`,
        })),
    )
}

const fits = (
  binding: Binding,
  distribution: { standard: string; nature: string },
) =>
  (!binding.match?.standard ||
    binding.match.standard === distribution.standard) &&
  (!binding.match?.nature || binding.match.nature === distribution.nature)

const pausedIds = (pauses: Pause[]) =>
  new Set(pauses.flatMap((pause) => (pause.bindingId ? [pause.bindingId] : [])))

// The enabled bindings of a flow that contribute to a target, least specific first: the rules
// that fit a distribution and its override, or the `all` bindings of a dataset or catalog flow.
function contributing(flow: string, distributionId: string | undefined) {
  const distribution = distributionId ? catalog.get(distributionId) : undefined
  const facts = distribution && {
    standard: distribution.standard.name,
    nature: distribution.nature,
  }
  return bindings
    .filter(
      (binding) =>
        binding.flow === flow &&
        !binding.orphan &&
        (distributionId
          ? ((binding.scope === 'rule' ||
              (binding.scope === 'dataset' &&
                binding.datasetId === distribution?.datasetId)) &&
              facts &&
              fits(binding, facts)) ||
            (binding.scope === 'distribution' &&
              binding.distributionId === distributionId)
          : binding.scope === 'all'),
    )
    .sort((a, b) => bindingRank(a) - bindingRank(b))
}

// The pauses that hold a run of the flow for the target: `global` and every paused binding that
// contributes to it, a disabled one included.
export function holdingPauses(
  pauses: Pause[],
  flow: string,
  distributionId: string | undefined,
) {
  const paused = pausedIds(pauses)
  return [
    ...(pauses.some((pause) => pause.key === 'global') ? ['global'] : []),
    ...contributing(flow, distributionId)
      .filter((binding) => paused.has(binding.id))
      .map((binding) => `binding:${binding.id}`),
  ]
}

// Standards whose bindings carry a param their flow revision does not declare, so the mocked
// engine lists their flows inert with an error.
const staleParamStandards = new Set(['siri'])

function resolve(distributionId: string, deps: SetupDeps) {
  const distribution = catalog.get(distributionId)
  if (!distribution) return undefined
  const facts = {
    standard: distribution.standard.name,
    nature: distribution.nature,
  }
  const result: EffectiveFlow[] = []
  if (distribution.lifecycle !== 'retired')
    for (const record of flows) {
      const fitting = contributing(record.name, distributionId)
      const top = fitting[fitting.length - 1]
      if (!top?.enabled) continue
      const group = fitting.filter((binding) => binding.enabled)
      if (!record.active) {
        result.push({
          flow: record.name,
          pinned: false,
          params: {},
          bindingIds: group.map((binding) => binding.id),
          winningBindingId: top.id,
          inactive: true,
          error: `flow ${record.name} is inactive; activate a revision to run it`,
        })
        continue
      }
      const pinned = top.pinnedRevision
      const revision = pinned ?? record.active
      const pins: Record<string, number> = {}
      for (const binding of group) Object.assign(pins, binding.scriptPins)
      const scriptRevisions: Record<string, number> = {}
      const missing: string[] = []
      for (const use of scriptsUsed(
        loadFlow(flowRevision(record, revision).content),
      )) {
        const stored = scripts.find((item) => item.name === use.name)
        const chosen = pins[use.name] ?? use.pinned ?? stored?.active
        if (chosen) scriptRevisions[use.name] = chosen
        else missing.push(use.name)
      }
      const defaults = flowRevision(record, revision).definition?.params ?? {}
      const params = Object.fromEntries(
        Object.entries(defaults)
          .filter(([, spec]) => 'default' in spec)
          .map(([name, spec]) => [name, spec.default]),
      )
      for (const binding of group) Object.assign(params, binding.params)
      const stale = Object.keys(params).find((name) => !(name in defaults))
      const error = staleParamStandards.has(facts.standard)
        ? `param window is not declared by revision ${revision}`
        : stale
          ? `param ${stale} is not declared by revision ${revision}`
          : missing.length
            ? `script ${missing[0]} has no active revision and nothing pins one`
            : undefined
      const schedule = error ? undefined : (top.schedule ?? undefined)
      const lastRun = deps.lastRun(record.name, distributionId)
      const next =
        schedule &&
        Date.parse(lastRun?.finishedAt ?? '') + schedule.everySeconds * 1000
      const paused = pausedIds(deps.pauses())
      const pausedBindingIds = group
        .filter((binding) => paused.has(binding.id))
        .map((binding) => binding.id)
      const holder = deps.pauses().some((pause) => pause.key === 'global')
        ? 'global'
        : pausedBindingIds.length
          ? `binding:${pausedBindingIds[pausedBindingIds.length - 1]}`
          : undefined
      result.push({
        flow: record.name,
        revision,
        pinned: pinned !== undefined,
        ...(Object.keys(scriptRevisions).length ? { scriptRevisions } : {}),
        params,
        ...(schedule ? { schedule } : {}),
        bindingIds: group.map((binding) => binding.id),
        winningBindingId: top.id,
        ...(pausedBindingIds.length ? { pausedBindingIds } : {}),
        ...(error ? { error } : {}),
        ...(schedule
          ? {
              nextRunAt: iso(
                Number.isFinite(next) && next ? next : now() + 600_000,
              ),
            }
          : {}),
        ...(holder ? { pausedBy: holder as never } : {}),
        ...(lastRun ? { lastRun } : {}),
      })
    }
  return {
    distributionId,
    standard: facts.standard as never,
    nature: facts.nature,
    lifecycle: distribution.lifecycle,
    flows: result,
  }
}

function validateParams(flow: string, params: Record<string, unknown>) {
  const record = flows.find((item) => item.name === flow)
  if (!record) return `flow ${flow} not found`
  const declared =
    flowRevision(record, record.active || newest(record)).definition?.params ??
    {}
  for (const [name, value] of Object.entries(params)) {
    const spec = declared[name]
    if (!spec) return `param ${name} is not declared by flow ${flow}`
    const kind = Array.isArray(value) ? 'list' : typeof value
    const expected =
      spec.type === 'integer' || spec.type === 'number' ? 'number' : spec.type
    if (kind !== expected) return `param ${name} must be of type ${spec.type}`
    if (spec.type === 'integer' && !Number.isInteger(value))
      return `param ${name} must be an integer`
    if (spec.enum && spec.type !== 'list' && !spec.enum.includes(value))
      return `param ${name} must be one of ${spec.enum.join(', ')}`
  }
  return ''
}

const pauseOf = (pauses: Pause[], id: string) =>
  pauses.find((pause) => pause.key === `binding:${id}`) ?? null

// A stored binding as the engine lists it: its pause, when it fires next for the targets it
// decides, and the latest run of the targets it contributes to.
function present(
  binding: Binding,
  resolved: Map<string, EffectiveFlow[]>,
  deps: SetupDeps,
): Binding {
  let next: number | undefined
  let last: BindingRun | undefined
  if (!binding.orphan)
    for (const [target, flowsOf] of resolved)
      for (const item of flowsOf) {
        if (item.flow !== binding.flow) continue
        if (item.winningBindingId === binding.id && item.nextRunAt) {
          const at = Date.parse(item.nextRunAt)
          if (next === undefined || at < next) next = at
        }
        const run = item.lastRun
        if (item.bindingIds.includes(binding.id) && run) {
          const newer =
            !last ||
            (last.finishedAt !== undefined &&
              (!run.finishedAt || run.finishedAt > last.finishedAt))
          if (newer)
            last = {
              id: run.id,
              status: run.status,
              ...(run.finishedAt ? { finishedAt: run.finishedAt } : {}),
              target,
            }
        }
      }
  return {
    ...binding,
    paused: pauseOf(deps.pauses(), binding.id),
    ...(binding.schedule && next !== undefined ? { nextRunAt: iso(next) } : {}),
    ...(last ? { lastRun: last } : {}),
  }
}

function resolveAll(deps: SetupDeps) {
  const all = new Map<string, EffectiveFlow[]>()
  for (const id of catalog.keys()) all.set(id, resolve(id, deps)?.flows ?? [])
  return all
}

function bindingId(input: BindingInput) {
  if (input.scope === 'rule')
    return `rule.${input.flow}.${input.match?.standard ?? 'any'}.${input.match?.nature ?? 'any'}`
  if (input.scope === 'dataset')
    return `dataset.${input.flow}.${input.datasetId}.${input.match?.standard ?? 'any'}.${input.match?.nature ?? 'any'}`
  if (input.scope === 'distribution')
    return `distribution.${input.flow}.${input.distributionId}`
  return `all.${input.flow}`
}

function record(
  id: string,
  request: Request,
  action: BindingChange['action'],
  before?: Record<string, unknown>,
  after?: Record<string, unknown>,
) {
  const entry: BindingChange = {
    at: iso(now()),
    writer: actorOf(request),
    writerKind: 'human',
    action,
    ...(before ? { before } : {}),
    ...(after ? { after } : {}),
  }
  history.set(id, [entry, ...(history.get(id) ?? [])])
}

const flowNotFound = (name: string) =>
  problem(404, 'Not found', `flow ${name} not found`)
const scriptNotFound = (name: string) =>
  problem(404, 'Not found', `script ${name} not found`)
const bindingNotFound = (id: string) =>
  problem(404, 'Not found', `binding ${id} not found`)

function revisionNumber(value: unknown) {
  return Number(value)
}

export function setupHandlers(deps: SetupDeps): HttpHandler[] {
  return [
    http.get('*/orchestrator/flows', ({ request }) => {
      const denied = guard(request, 'pipeline-viewer')
      if (denied) return denied
      return HttpResponse.json(
        flows.map((item) => flowSummary(item, deps.pauses())),
      )
    }),
    http.get('*/orchestrator/flows/:flow', ({ request, params }) => {
      const denied = guard(request, 'pipeline-viewer')
      if (denied) return denied
      const item = flows.find((entry) => entry.name === params.flow)
      if (!item) return flowNotFound(String(params.flow))
      return HttpResponse.json({
        flow: flowSummary(item, deps.pauses()),
        active: flowRevision(item, item.active || newest(item)),
      })
    }),
    http.get('*/orchestrator/flows/:flow/revisions', ({ request, params }) => {
      const denied = guard(request, 'pipeline-viewer')
      if (denied) return denied
      const item = flows.find((entry) => entry.name === params.flow)
      if (!item) return flowNotFound(String(params.flow))
      const url = new URL(request.url)
      const items = item.revisions
        .map((_, index) => summary(flowRevision(item, index + item.base)))
        .reverse()
      return HttpResponse.json(
        paged(
          items,
          url.searchParams.get('cursor'),
          Number(url.searchParams.get('limit') ?? 50),
        ),
      )
    }),
    http.get(
      '*/orchestrator/flows/:flow/revisions/:revision',
      ({ request, params }) => {
        const denied = guard(request, 'pipeline-viewer')
        if (denied) return denied
        const item = flows.find((entry) => entry.name === params.flow)
        if (!item) return flowNotFound(String(params.flow))
        const number = revisionNumber(params.revision)
        if (!item.revisions[number - item.base])
          return problem(404, 'Not found', `revision ${number} not found`)
        return HttpResponse.json(flowRevision(item, number))
      },
    ),
    http.get(
      '*/orchestrator/flows/:flow/revisions/:revision/diff',
      ({ request, params }) => {
        const denied = guard(request, 'pipeline-viewer')
        if (denied) return denied
        const item = flows.find((entry) => entry.name === params.flow)
        if (!item) return flowNotFound(String(params.flow))
        const to = revisionNumber(params.revision)
        const against = new URL(request.url).searchParams.get('against')
        const from = against ? Number(against) : to - 1
        const newer = item.revisions[to - item.base]
        const older = item.revisions[from - item.base]
        if (!newer || !older)
          return problem(404, 'Not found', 'no revision to compare with')
        return HttpResponse.json({
          from,
          to,
          unified: unified(
            String(params.flow),
            from,
            to,
            older.content,
            newer.content,
          ),
        })
      },
    ),
    http.get('*/orchestrator/scripts', ({ request }) => {
      const denied = guard(request, 'pipeline-viewer')
      if (denied) return denied
      return HttpResponse.json(scripts.map(scriptSummary))
    }),
    http.get('*/orchestrator/scripts/:script', ({ request, params }) => {
      const denied = guard(request, 'pipeline-viewer')
      if (denied) return denied
      const item = scripts.find((entry) => entry.name === params.script)
      if (!item) return scriptNotFound(String(params.script))
      return HttpResponse.json({
        script: scriptSummary(item),
        active: scriptRevision(item, item.active || item.revisions.length),
      })
    }),
    http.get(
      '*/orchestrator/scripts/:script/revisions',
      ({ request, params }) => {
        const denied = guard(request, 'pipeline-viewer')
        if (denied) return denied
        const item = scripts.find((entry) => entry.name === params.script)
        if (!item) return scriptNotFound(String(params.script))
        const url = new URL(request.url)
        const items = item.revisions
          .map((_, index) => summary(scriptRevision(item, index + 1)))
          .reverse()
        return HttpResponse.json(
          paged(
            items,
            url.searchParams.get('cursor'),
            Number(url.searchParams.get('limit') ?? 50),
          ),
        )
      },
    ),
    http.get(
      '*/orchestrator/scripts/:script/revisions/:revision',
      ({ request, params }) => {
        const denied = guard(request, 'pipeline-viewer')
        if (denied) return denied
        const item = scripts.find((entry) => entry.name === params.script)
        if (!item) return scriptNotFound(String(params.script))
        const number = revisionNumber(params.revision)
        if (!item.revisions[number - 1])
          return problem(404, 'Not found', `revision ${number} not found`)
        return HttpResponse.json(scriptRevision(item, number))
      },
    ),
    http.get(
      '*/orchestrator/scripts/:script/revisions/:revision/diff',
      ({ request, params }) => {
        const denied = guard(request, 'pipeline-viewer')
        if (denied) return denied
        const item = scripts.find((entry) => entry.name === params.script)
        if (!item) return scriptNotFound(String(params.script))
        const to = revisionNumber(params.revision)
        const against = new URL(request.url).searchParams.get('against')
        const from = against ? Number(against) : to - 1
        const newer = item.revisions[to - 1]
        const older = item.revisions[from - 1]
        if (!newer || !older)
          return problem(404, 'Not found', 'no revision to compare with')
        return HttpResponse.json({
          from,
          to,
          unified: unified(
            String(params.script),
            from,
            to,
            older.content,
            newer.content,
          ),
        })
      },
    ),
    http.post(
      '*/orchestrator/scripts/:script/revisions',
      async ({ request, params }) => {
        const denied = guard(request, 'pipeline-author')
        if (denied) return denied
        const name = String(params.script)
        const input = (await request.json()) as ScriptRevisionInput
        const problems: ValidationProblem[] = []
        if (input.language !== 'python')
          problems.push({
            path: 'language',
            message: `language ${input.language} is not supported; use python`,
          })
        if (!input.content.trim())
          problems.push({ path: 'content', message: 'the script is empty' })
        else problems.push(...checkPython(input.content))
        if (problems.length) return invalidScript(problems)

        const existing = scripts.find((entry) => entry.name === name)
        const author = actorOf(request)
        if (!existing) {
          const record: ScriptRecord = {
            name,
            description: /^\s*"""(.+?)"""/m.exec(input.content)?.[1] ?? '',
            active: input.activate ? 1 : 0,
            revisions: [
              {
                content: input.content,
                message: input.message,
                days: 0,
                author,
              },
            ],
          }
          scripts.push(record)
          return HttpResponse.json(scriptRevision(record, 1), { status: 201 })
        }
        const latest = existing.revisions.length
        if (input.baseRevision === undefined)
          return problem(400, 'Bad request', 'baseRevision is required')
        if (input.baseRevision !== latest)
          return typedProblem(
            409,
            'stale-revision',
            `${name} is at revision ${latest}, the edit started from revision ${input.baseRevision}`,
          )
        if (existing.revisions[latest - 1]!.content === input.content)
          return HttpResponse.json(scriptRevision(existing, latest))
        existing.revisions.push({
          content: input.content,
          message: input.message,
          days: 0,
          author,
        })
        existing.description =
          /^\s*"""(.+?)"""/m.exec(input.content)?.[1] ?? existing.description
        if (input.activate) activateScript(existing, latest + 1)
        return HttpResponse.json(scriptRevision(existing, latest + 1), {
          status: 201,
        })
      },
    ),
    http.post(
      '*/orchestrator/scripts/:script/activate',
      async ({ request, params }) => {
        const denied = guard(request, 'pipeline-author')
        if (denied) return denied
        const item = scripts.find((entry) => entry.name === params.script)
        if (!item) return scriptNotFound(String(params.script))
        const input = (await request.json()) as ActivateRequest
        if (!item.revisions[input.revision - 1])
          return problem(
            404,
            'Not found',
            `revision ${input.revision} not found`,
          )
        activateScript(item, input.revision)
        return HttpResponse.json(scriptSummary(item))
      },
    ),
    http.post('*/orchestrator/flows/validate', async ({ request }) => {
      const denied = guard(request, 'pipeline-viewer')
      if (denied) return denied
      const body = (await request.json()) as { content?: string }
      return HttpResponse.json(validateFlowYaml(body.content ?? '', registry()))
    }),
    http.post(
      '*/orchestrator/flows/:flow/revisions',
      async ({ request, params }) => {
        const denied = guard(request, 'pipeline-author')
        if (denied) return denied
        const name = String(params.flow)
        const input = (await request.json()) as {
          content: string
          message: string
          baseRevision?: number
          activate?: boolean
        }
        const checked = validateFlowYaml(input.content, registry())
        const problems = [...checked.problems]
        const named = checked.definition?.name
        if (typeof named === 'string' && named !== name)
          problems.push({
            path: 'name',
            message: `name "${named}" must match the flow's name "${name}"`,
          })
        if (problems.length) return invalidFlow(problems)

        const existing = flows.find((entry) => entry.name === name)
        if (!existing) {
          const created: FlowRecord = {
            name,
            base: 1,
            active: input.activate ? 1 : 0,
            revisions: [
              {
                content: input.content,
                message: input.message,
                days: 0,
                author: actorOf(request),
              },
            ],
          }
          flows.push(created)
          return HttpResponse.json(flowRevision(created, 1), { status: 201 })
        }
        const latest = newest(existing)
        if (input.baseRevision === undefined)
          return problem(400, 'Bad request', 'baseRevision is required')
        if (input.baseRevision !== latest)
          return typedProblem(
            409,
            'stale-revision',
            `${name} is at revision ${latest}, the edit started from revision ${input.baseRevision}`,
          )
        if (
          existing.revisions[latest - existing.base]!.content === input.content
        )
          return HttpResponse.json(flowRevision(existing, latest))
        existing.revisions.push({
          content: input.content,
          message: input.message,
          days: 0,
          author: actorOf(request),
        })
        if (input.activate) activateFlowRevision(existing, latest + 1)
        return HttpResponse.json(flowRevision(existing, latest + 1), {
          status: 201,
        })
      },
    ),
    http.post(
      '*/orchestrator/flows/:flow/deactivate',
      async ({ request, params }) => {
        const denied = guard(request, 'pipeline-author')
        if (denied) return denied
        const item = flows.find((entry) => entry.name === params.flow)
        if (!item) return flowNotFound(String(params.flow))
        const input = (await request.json()) as { message?: string }
        if (!input.message?.trim())
          return problem(400, 'Bad request', 'message is required')
        item.active = 0
        return HttpResponse.json(flowSummary(item, deps.pauses()))
      },
    ),
    http.post(
      '*/orchestrator/flows/:flow/activate',
      async ({ request, params }) => {
        const denied = guard(request, 'pipeline-author')
        if (denied) return denied
        const item = flows.find((entry) => entry.name === params.flow)
        if (!item) return flowNotFound(String(params.flow))
        const input = (await request.json()) as ActivateRequest
        if (!item.revisions[input.revision - item.base])
          return problem(
            404,
            'Not found',
            `revision ${input.revision} not found`,
          )
        const broken = bindingsBroken(item, input.revision)
        if (broken.length && !input.force)
          return typedProblem(
            422,
            'invalid-bindings',
            `${broken.length} ${broken.length === 1 ? 'binding' : 'bindings'} would become invalid`,
            { title: 'Invalid bindings', problems: broken },
          )
        activateFlowRevision(item, input.revision)
        return HttpResponse.json(flowSummary(item, deps.pauses()))
      },
    ),
    http.get('*/orchestrator/bindings', ({ request }) => {
      const denied = guard(request, 'pipeline-viewer')
      if (denied) return denied
      const url = new URL(request.url)
      const flow = url.searchParams.get('flow')
      const scope = url.searchParams.get('scope')
      const distribution = url.searchParams.get('distributionId')
      const dataset = url.searchParams.get('datasetId')
      const paused = url.searchParams.get('paused')
      const lastStatus = url.searchParams.get('lastStatus')
      const resolved = resolveAll(deps)
      return HttpResponse.json(
        bindings
          .filter(
            (binding) =>
              (!flow || binding.flow === flow) &&
              (!scope || binding.scope === scope) &&
              (!distribution || binding.distributionId === distribution) &&
              (!dataset || binding.datasetId === dataset) &&
              (paused === null ||
                Boolean(pauseOf(deps.pauses(), binding.id)) ===
                  (paused === 'true')),
          )
          .sort(
            (a, b) =>
              (a.scope === 'distribution' ? 1 : 0) -
                (b.scope === 'distribution' ? 1 : 0) ||
              a.flow.localeCompare(b.flow) ||
              bindingRank(a) - bindingRank(b),
          )
          .map((binding) => present(binding, resolved, deps))
          .filter(
            (binding) => !lastStatus || binding.lastRun?.status === lastStatus,
          ),
      )
    }),
    http.post('*/orchestrator/bindings', async ({ request }) => {
      const denied = guard(request, 'pipeline-author')
      if (denied) return denied
      const input = (await request.json()) as BindingInput
      if (!flows.some((item) => item.name === input.flow))
        return flowNotFound(input.flow)
      if (
        input.scope === 'distribution' &&
        !catalog.has(input.distributionId ?? '')
      )
        return problem(
          404,
          'Not found',
          `distribution ${input.distributionId} not found`,
        )
      if (
        input.scope === 'dataset' &&
        ![...catalog.values()].some(
          (item) => item.datasetId === (input.datasetId ?? ''),
        )
      )
        return problem(404, 'Not found', `dataset ${input.datasetId} not found`)
      const id = bindingId(input)
      if (bindings.some((binding) => binding.id === id))
        return problem(409, 'Conflict', `binding ${id} already exists`)
      if (input.schedule === undefined)
        return problem(
          422,
          'Invalid',
          'the schedule is required: an interval, or null for manual runs only',
        )
      const invalid = validateParams(input.flow, input.params ?? {})
      if (invalid) return problem(422, 'Invalid', invalid)
      const created: Binding = {
        id: id as Binding['id'],
        scope: input.scope,
        flow: input.flow,
        ...(input.match ? { match: input.match } : {}),
        ...(input.datasetId ? { datasetId: input.datasetId } : {}),
        ...(input.distributionId
          ? { distributionId: input.distributionId }
          : {}),
        params: input.params ?? {},
        schedule: input.schedule,
        ...(input.pinnedRevision
          ? { pinnedRevision: input.pinnedRevision }
          : {}),
        ...(input.scriptPins && Object.keys(input.scriptPins).length
          ? { scriptPins: input.scriptPins }
          : {}),
        enabled: input.enabled ?? true,
        version: 1,
        writtenBy: actorOf(request),
        writerKind: 'human',
        writtenAt: iso(now()),
      }
      bindings.push(created)
      record(id, request, 'created', undefined, created)
      return HttpResponse.json({ ...created, paused: null }, { status: 201 })
    }),
    http.get('*/orchestrator/bindings/:bindingId', ({ request, params }) => {
      const denied = guard(request, 'pipeline-viewer')
      if (denied) return denied
      const found = bindings.find((binding) => binding.id === params.bindingId)
      return found
        ? HttpResponse.json(present(found, resolveAll(deps), deps))
        : bindingNotFound(String(params.bindingId))
    }),
    http.put(
      '*/orchestrator/bindings/:bindingId',
      async ({ request, params }) => {
        const denied = guard(request, 'pipeline-author')
        if (denied) return denied
        const found = bindings.find(
          (binding) => binding.id === params.bindingId,
        )
        if (!found) return bindingNotFound(String(params.bindingId))
        const input = (await request.json()) as BindingInput
        if (input.version !== found.version)
          return problem(
            409,
            'Conflict',
            `binding is at version ${found.version}, not ${input.version}`,
          )
        if (input.schedule === undefined)
          return problem(
            422,
            'Invalid',
            'the schedule is required: an interval, or null for manual runs only',
          )
        const invalid = validateParams(found.flow, input.params ?? {})
        if (invalid) return problem(422, 'Invalid', invalid)
        const before = { ...found }
        Object.assign(found, {
          params: input.params ?? {},
          schedule: input.schedule,
          enabled: input.enabled ?? true,
          version: found.version + 1,
          writtenBy: actorOf(request),
          writtenAt: iso(now()),
        })
        if (input.pinnedRevision) found.pinnedRevision = input.pinnedRevision
        else delete found.pinnedRevision
        if (input.scriptPins && Object.keys(input.scriptPins).length)
          found.scriptPins = input.scriptPins
        else delete found.scriptPins
        record(found.id, request, 'replaced', before, found)
        return HttpResponse.json(present(found, resolveAll(deps), deps))
      },
    ),
    http.delete('*/orchestrator/bindings/:bindingId', ({ request, params }) => {
      const denied = guard(request, 'pipeline-author')
      if (denied) return denied
      const found = bindings.find((binding) => binding.id === params.bindingId)
      if (!found) return bindingNotFound(String(params.bindingId))
      bindings = bindings.filter((binding) => binding !== found)
      const list = deps.pauses()
      const held = list.findIndex((item) => item.key === `binding:${found.id}`)
      if (held >= 0) list.splice(held, 1)
      record(found.id, request, 'deleted', found)
      return new HttpResponse(null, { status: 204 })
    }),
    http.put(
      '*/orchestrator/bindings/:bindingId/schedule',
      async ({ request, params }) => {
        const denied = guard(request, 'pipeline-operator')
        if (denied) return denied
        const found = bindings.find(
          (binding) => binding.id === params.bindingId,
        )
        if (!found) return bindingNotFound(String(params.bindingId))
        const input = (await request.json()) as {
          schedule: Binding['schedule']
          version: number
        }
        if (input.version !== found.version)
          return problem(
            409,
            'Conflict',
            `binding is at version ${found.version}, not ${input.version}`,
          )
        record(
          found.id,
          request,
          'schedule',
          { schedule: found.schedule },
          { schedule: input.schedule },
        )
        Object.assign(found, {
          schedule: input.schedule,
          version: found.version + 1,
          writtenBy: actorOf(request),
          writtenAt: iso(now()),
        })
        return HttpResponse.json(present(found, resolveAll(deps), deps))
      },
    ),
    http.get(
      '*/orchestrator/bindings/:bindingId/history',
      ({ request, params }) => {
        const denied = guard(request, 'pipeline-viewer')
        if (denied) return denied
        const found = bindings.find(
          (binding) => binding.id === params.bindingId,
        )
        if (!found) return bindingNotFound(String(params.bindingId))
        return HttpResponse.json(history.get(found.id) ?? [])
      },
    ),
    http.get(
      '*/orchestrator/distributions/:distributionId/flows',
      ({ request, params }) => {
        const denied = guard(request, 'pipeline-viewer')
        if (denied) return denied
        const resolved = resolve(String(params.distributionId), deps)
        return resolved
          ? HttpResponse.json(resolved)
          : problem(
              404,
              'Not found',
              `distribution ${params.distributionId} not found`,
            )
      },
    ),
    http.get('*/orchestrator/distribution-flows', ({ request }) => {
      const denied = guard(request, 'pipeline-viewer')
      if (denied) return denied
      const url = new URL(request.url)
      const flow = url.searchParams.get('flow')
      const standard = url.searchParams.get('standard')
      const nature = url.searchParams.get('nature')
      const items = [...catalog.keys()]
        .sort((a, b) => a.localeCompare(b))
        .map((id) => resolve(id, deps)!)
        .filter(
          (item) =>
            (!standard || item.standard === standard) &&
            (!nature || item.nature === nature),
        )
        .map((item) =>
          flow
            ? {
                ...item,
                flows: item.flows.filter((entry) => entry.flow === flow),
              }
            : item,
        )
        .filter((item) => !flow || item.flows.length > 0)
      return HttpResponse.json(
        paged(
          items,
          url.searchParams.get('cursor'),
          Number(url.searchParams.get('limit') ?? 50),
        ),
      )
    }),
    http.post('*/orchestrator/bindings/pause', async ({ request }) => {
      const denied = guard(request, 'pipeline-operator')
      if (denied) return denied
      const body = (await request.json()) as {
        bindingIds?: string[]
        global?: boolean
        reason?: string
      }
      const missing = (body.bindingIds ?? []).find(
        (id) => !bindings.some((binding) => binding.id === id),
      )
      if (missing) return bindingNotFound(missing)
      const list = deps.pauses()
      const made: Pause[] = []
      const set = (pause: Pause) => {
        const index = list.findIndex((item) => item.key === pause.key)
        if (index >= 0)
          list[index] = {
            ...list[index]!,
            ...(pause.reason ? { reason: pause.reason } : {}),
          }
        else list.push(pause)
        made.push(list.find((item) => item.key === pause.key)!)
      }
      const base = {
        pausedBy: actorOf(request),
        pausedAt: iso(now()),
        ...(body.reason ? { reason: body.reason } : {}),
      }
      if (body.global) set({ key: 'global', scope: 'global', ...base })
      for (const id of body.bindingIds ?? []) {
        const binding = bindings.find((item) => item.id === id)!
        set({
          key: `binding:${id}` as Pause['key'],
          scope: 'binding',
          bindingId: id as Pause['bindingId'],
          flow: binding.flow,
          ...base,
        })
      }
      return HttpResponse.json(made)
    }),
    http.post('*/orchestrator/bindings/resume', async ({ request }) => {
      const denied = guard(request, 'pipeline-operator')
      if (denied) return denied
      const body = (await request.json()) as {
        bindingIds?: string[]
        global?: boolean
      }
      const keys = new Set([
        ...(body.global ? ['global'] : []),
        ...(body.bindingIds ?? []).map((id) => `binding:${id}`),
      ])
      const list = deps.pauses()
      for (let index = list.length - 1; index >= 0; index--)
        if (keys.has(list[index]!.key)) list.splice(index, 1)
      return new HttpResponse(null, { status: 204 })
    }),
    http.post(
      '*/orchestrator/bindings/:bindingId/override',
      async ({ request, params }) => {
        const denied = guard(request, 'pipeline-operator')
        if (denied) return denied
        const source = bindings.find(
          (binding) => binding.id === params.bindingId,
        )
        if (!source) return bindingNotFound(String(params.bindingId))
        const { distributionId } = (await request.json()) as {
          distributionId: string
        }
        const distribution = catalog.get(distributionId)
        if (!distribution)
          return problem(
            404,
            'Not found',
            `distribution ${distributionId} not found`,
          )
        const id = `distribution.${source.flow}.${distributionId}`
        const existing = bindings.find((binding) => binding.id === id)
        if (existing)
          return HttpResponse.json(present(existing, resolveAll(deps), deps))
        if (source.scope !== 'rule' && source.scope !== 'dataset')
          return problem(
            409,
            'Conflict',
            'only a rule or a dataset binding can be overridden: `all` bindings and overrides have nothing to override',
          )
        const group = contributing(source.flow, distributionId).filter(
          (binding) =>
            binding.enabled &&
            (binding.scope === 'rule' || binding.scope === 'dataset'),
        )
        if (!group.includes(source))
          return problem(
            409,
            'Conflict',
            `${source.id} does not match ${distributionId}`,
          )
        const top = group[group.length - 1]!
        const mergedParams: Record<string, unknown> = {}
        const pins: Record<string, number> = {}
        for (const binding of group) {
          Object.assign(mergedParams, binding.params)
          Object.assign(pins, binding.scriptPins)
        }
        const created: Binding = {
          id: id as Binding['id'],
          scope: 'distribution',
          flow: source.flow,
          distributionId,
          params: mergedParams,
          schedule: top.schedule,
          ...(top.pinnedRevision ? { pinnedRevision: top.pinnedRevision } : {}),
          ...(Object.keys(pins).length ? { scriptPins: pins } : {}),
          enabled: true,
          version: 1,
          writtenBy: actorOf(request),
          writerKind: 'human',
          writtenAt: iso(now()),
        }
        bindings.push(created)
        record(id, request, 'created', undefined, created)
        return HttpResponse.json(present(created, resolveAll(deps), deps), {
          status: 201,
        })
      },
    ),
    http.put('*/orchestrator/pauses/:pauseKey', async ({ request, params }) => {
      const denied = guard(request, 'pipeline-operator')
      if (denied) return denied
      const key = String(params.pauseKey)
      const body = (await request.json().catch(() => ({}))) as {
        reason?: string
      }
      const id = key.startsWith('binding:') ? key.slice(8) : ''
      const binding = bindings.find((item) => item.id === id)
      if (key !== 'global' && !binding) return bindingNotFound(id)
      const pause: Pause = {
        key: key as Pause['key'],
        scope: binding ? 'binding' : 'global',
        ...(binding
          ? { bindingId: id as Pause['bindingId'], flow: binding.flow }
          : {}),
        ...(body.reason ? { reason: body.reason } : {}),
        pausedBy: actorOf(request),
        pausedAt: iso(now()),
      }
      const list = deps.pauses()
      const index = list.findIndex((item) => item.key === key)
      if (index >= 0) list[index] = pause
      else list.push(pause)
      return HttpResponse.json(pause)
    }),
    http.delete('*/orchestrator/pauses/:pauseKey', ({ request, params }) => {
      const denied = guard(request, 'pipeline-operator')
      if (denied) return denied
      const list = deps.pauses()
      const index = list.findIndex((item) => item.key === params.pauseKey)
      if (index >= 0) list.splice(index, 1)
      return new HttpResponse(null, { status: 204 })
    }),
  ]
}
