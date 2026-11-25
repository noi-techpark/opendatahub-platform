import {
  snippetCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from '@codemirror/autocomplete'
import type { MessageKey } from '@opendatahub/i18n'
import type { Translate } from './text.ts'

// The script SDK `opendatahub_flow` (PLAN §9, engine/python/opendatahub_flow), as completions.

type Kind = 'method' | 'property' | 'function' | 'class'

interface Member {
  name: string
  kind: Kind
  detail: string
  info: MessageKey
  // Text to insert when it differs from the name.
  apply?: string
  // Named values of the message, for code the text quotes.
  values?: Record<string, string>
}

const method = (
  name: string,
  detail: string,
  info: MessageKey,
  apply = `${name}(\${})`,
): Member => ({ name, kind: 'method', detail, info, apply })

const property = (name: string, detail: string, info: MessageKey): Member => ({
  name,
  kind: 'property',
  detail,
  info,
})

const typed = (name: string, returns: string, info: MessageKey): Member =>
  method(name, `(name, default?) -> ${returns}`, info, `${name}("\${}")`)

const inputs: Member[] = [
  method(
    'get',
    '(name, default?) -> Any',
    'backoffice.pipelines.scriptCode.sdk.inputs.get',
    'get("${}")',
  ),
  typed('str', 'str', 'backoffice.pipelines.scriptCode.sdk.inputs.str'),
  typed('int', 'int', 'backoffice.pipelines.scriptCode.sdk.inputs.int'),
  typed('float', 'float', 'backoffice.pipelines.scriptCode.sdk.inputs.float'),
  typed('bool', 'bool', 'backoffice.pipelines.scriptCode.sdk.inputs.bool'),
  typed('list', 'list', 'backoffice.pipelines.scriptCode.sdk.inputs.list'),
  typed('dict', 'dict', 'backoffice.pipelines.scriptCode.sdk.inputs.dict'),
  method(
    'file',
    '(name) -> InputFile',
    'backoffice.pipelines.scriptCode.sdk.inputs.file',
    'file("${}")',
  ),
  method(
    'files',
    '(name) -> list[InputFile | None]',
    'backoffice.pipelines.scriptCode.sdk.inputs.files',
    'files("${}")',
  ),
  method(
    'open',
    '(name, mode="r") -> IO',
    'backoffice.pipelines.scriptCode.sdk.inputs.open',
    'open("${}")',
  ),
  method(
    'names',
    '() -> list[str]',
    'backoffice.pipelines.scriptCode.sdk.inputs.names',
  ),
]

const outputs: Member[] = [
  method(
    'set',
    '(name, value)',
    'backoffice.pipelines.scriptCode.sdk.outputs.set',
    'set("${}", ${})',
  ),
  method(
    'file',
    '(name, media_type=...) -> OutputFile',
    'backoffice.pipelines.scriptCode.sdk.outputs.file',
    'file("${}", media_type="${}")',
  ),
  method(
    'is_set',
    '(name) -> bool',
    'backoffice.pipelines.scriptCode.sdk.outputs.isSet',
    'is_set("${}")',
  ),
]

const log: Member[] = [
  method(
    'debug',
    '(message, **fields)',
    'backoffice.pipelines.scriptCode.sdk.log.debug',
    'debug("${}")',
  ),
  method(
    'info',
    '(message, **fields)',
    'backoffice.pipelines.scriptCode.sdk.log.info',
    'info("${}")',
  ),
  method(
    'warn',
    '(message, **fields)',
    'backoffice.pipelines.scriptCode.sdk.log.warn',
    'warn("${}")',
  ),
  method(
    'error',
    '(message, **fields)',
    'backoffice.pipelines.scriptCode.sdk.log.error',
    'error("${}")',
  ),
]

const metrics: Member[] = [
  method(
    'count',
    '(name, n=1, **attrs)',
    'backoffice.pipelines.scriptCode.sdk.metrics.count',
    'count("${}")',
  ),
  method(
    'gauge',
    '(name, value, **attrs)',
    'backoffice.pipelines.scriptCode.sdk.metrics.gauge',
    'gauge("${}", ${})',
  ),
  method(
    'as_output',
    '(name)',
    'backoffice.pipelines.scriptCode.sdk.metrics.asOutput',
    'as_output("${}")',
  ),
]

const target: Member[] = [
  property(
    'distribution_id',
    'str | None',
    'backoffice.pipelines.scriptCode.sdk.target.distributionId',
  ),
  property(
    'dataset_id',
    'str | None',
    'backoffice.pipelines.scriptCode.sdk.target.datasetId',
  ),
  property(
    'access_url',
    'str | None',
    'backoffice.pipelines.scriptCode.sdk.target.accessUrl',
  ),
  property(
    'standard',
    'str | None',
    'backoffice.pipelines.scriptCode.sdk.target.standard',
  ),
  property(
    'nature',
    'str | None',
    'backoffice.pipelines.scriptCode.sdk.target.nature',
  ),
]

const run: Member[] = [
  property('id', 'str', 'backoffice.pipelines.scriptCode.sdk.run.id'),
  property('step_id', 'str', 'backoffice.pipelines.scriptCode.sdk.run.stepId'),
  property('flow', 'str', 'backoffice.pipelines.scriptCode.sdk.run.flow'),
  property(
    'revision',
    'int',
    'backoffice.pipelines.scriptCode.sdk.run.revision',
  ),
  property('attempt', 'int', 'backoffice.pipelines.scriptCode.sdk.run.attempt'),
  property(
    'item',
    'int | None',
    'backoffice.pipelines.scriptCode.sdk.run.item',
  ),
  property('mode', 'str', 'backoffice.pipelines.scriptCode.sdk.run.mode'),
  property(
    'trace_id',
    'str | None',
    'backoffice.pipelines.scriptCode.sdk.run.traceId',
  ),
  property('dry_run', 'bool', 'backoffice.pipelines.scriptCode.sdk.run.dryRun'),
]

const context: Member[] = [
  property(
    'inputs',
    'Inputs',
    'backoffice.pipelines.scriptCode.sdk.context.inputs',
  ),
  property(
    'params',
    'dict',
    'backoffice.pipelines.scriptCode.sdk.context.params',
  ),
  property(
    'outputs',
    'Outputs',
    'backoffice.pipelines.scriptCode.sdk.context.outputs',
  ),
  property(
    'target',
    'Target',
    'backoffice.pipelines.scriptCode.sdk.context.target',
  ),
  property('run', 'Run', 'backoffice.pipelines.scriptCode.sdk.context.run'),
  property(
    'log',
    'StepLogger',
    'backoffice.pipelines.scriptCode.sdk.context.log',
  ),
  property(
    'metrics',
    'Metrics',
    'backoffice.pipelines.scriptCode.sdk.context.metrics',
  ),
  {
    ...method(
      'span',
      '(name, attributes=None)',
      'backoffice.pipelines.scriptCode.sdk.context.span',
      'span("${}")',
    ),
    values: { usage: '`with ctx.span("name"):`' },
  },
  method(
    'progress',
    '(done, total=None, message="")',
    'backoffice.pipelines.scriptCode.sdk.context.progress',
    'progress(${})',
  ),
  method(
    'traced',
    '(func)',
    'backoffice.pipelines.scriptCode.sdk.context.traced',
    'traced',
  ),
  method(
    'ndjson',
    '(fp)',
    'backoffice.pipelines.scriptCode.sdk.context.ndjson',
    'ndjson(${})',
  ),
  method(
    'geojsonseq',
    '(fp)',
    'backoffice.pipelines.scriptCode.sdk.context.geojsonseq',
    'geojsonseq(${})',
  ),
]

const members: Record<string, Member[]> = {
  ctx: context,
  'ctx.inputs': inputs,
  'ctx.outputs': outputs,
  'ctx.log': log,
  'ctx.metrics': metrics,
  'ctx.target': target,
  'ctx.run': run,
}

const entryPoint = '@step def main(ctx)'

const importable = [
  ['step', 'function'],
  ['Context', 'class'],
  ['InputFile', 'class'],
  ['OutputFile', 'class'],
  ['OutputError', 'class'],
  ['Run', 'class'],
  ['Target', 'class'],
] as const

const importInfo = (name: (typeof importable)[number][0]) => {
  const keys = {
    step: 'backoffice.pipelines.scriptCode.sdk.imports.step',
    Context: 'backoffice.pipelines.scriptCode.sdk.imports.Context',
    InputFile: 'backoffice.pipelines.scriptCode.sdk.imports.InputFile',
    OutputFile: 'backoffice.pipelines.scriptCode.sdk.imports.OutputFile',
    OutputError: 'backoffice.pipelines.scriptCode.sdk.imports.OutputError',
    Run: 'backoffice.pipelines.scriptCode.sdk.imports.Run',
    Target: 'backoffice.pipelines.scriptCode.sdk.imports.Target',
  } as const satisfies Record<string, MessageKey>
  return keys[name]
}

function toCompletion(member: Member, t: Translate): Completion {
  const options = {
    label: member.name,
    type: member.kind,
    detail: member.detail,
    info: t(member.info, member.values),
    boost: 10,
  }
  return member.apply ? snippetCompletion(member.apply, options) : options
}

function skeleton(t: Translate) {
  return snippetCompletion(
    '"""${A one-line description.}"""\nfrom opendatahub_flow import step\n\n\n@step\ndef main(ctx):\n    ${}',
    {
      label: 'step',
      detail: t('backoffice.pipelines.scriptCode.sdk.skeleton.detail'),
      info: t('backoffice.pipelines.scriptCode.sdk.skeleton.info'),
      type: 'keyword',
      boost: 5,
    },
  )
}

const path = /\b(ctx(?:\.[A-Za-z_]\w*)*)\.(\w*)$/
const importLine =
  /^\s*from\s+opendatahub_flow\s+import\s+(?:[\w\s,]*,\s*)?(\w*)$/
const decoratorLine = /^\s*@(\w*)$/

// A completion source for ctx.<member> chains, the import line and the @step decorator, with
// its descriptions in the language of `t`. Anything else is left to the Python language's own
// sources.
export function sdkCompletionSource(t: Translate) {
  return (context: CompletionContext): CompletionResult | null => {
    const line = context.state.doc.lineAt(context.pos)
    const before = line.text.slice(0, context.pos - line.from)

    const chain = path.exec(before)
    if (chain) {
      const options = members[chain[1]!]
      if (!options) return null
      return {
        from: context.pos - chain[2]!.length,
        options: options.map((member) => toCompletion(member, t)),
        validFor: /^\w*$/,
      }
    }

    const imported = importLine.exec(before)
    if (imported)
      return {
        from: context.pos - imported[1]!.length,
        options: importable.map(([label, type]) => ({
          label,
          type,
          info: t(importInfo(label), { entry: entryPoint }),
          detail: 'opendatahub_flow',
        })),
        validFor: /^\w*$/,
      }

    const decorated = decoratorLine.exec(before)
    if (decorated)
      return {
        from: context.pos - decorated[1]!.length,
        options: [
          {
            label: 'step',
            type: 'function',
            detail: 'opendatahub_flow',
            info: t('backoffice.pipelines.scriptCode.sdk.decorator', {
              entry: entryPoint,
            }),
            boost: 10,
          },
        ],
        validFor: /^\w*$/,
      }

    const word = context.matchBefore(/\w+/)
    if (!word && !context.explicit) return null
    const typedSoFar = word ? context.state.sliceDoc(word.from, word.to) : ''
    if (context.state.doc.toString().trim() !== typedSoFar) return null
    return { from: word?.from ?? context.pos, options: [skeleton(t)] }
  }
}

// The names offered after a ctx path such as `ctx.log`.
export function sdkMembers(path: string) {
  return members[path]?.map((member) => member.name) ?? []
}
