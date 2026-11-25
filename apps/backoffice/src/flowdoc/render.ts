import { stringify } from 'yaml'

// Longest line a rendered entry may take before a flow mapping is written as a block.
const WIDTH = 100

// Keys whose mapping is always written as a block, one entry per line.
const BLOCK_KEYS = new Set(['with', 'params', 'outputs', 'layout', 'nodes'])

const scalarOptions = { lineWidth: 0, flowCollectionPadding: false } as const
const flowOptions = { ...scalarOptions, collectionStyle: 'flow' } as const

export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isCollectionValue(value: unknown): boolean {
  return Array.isArray(value) || isPlainObject(value)
}

function isEmptyCollection(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.length === 0
  }
  return isPlainObject(value) && Object.keys(value).length === 0
}

function defined(value: Record<string, unknown>): [string, unknown][] {
  return Object.entries(value).filter(([, item]) => item !== undefined)
}

function withoutUndefined(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(withoutUndefined)
  }
  if (isPlainObject(value)) {
    return Object.fromEntries(
      defined(value).map(([key, item]) => [key, withoutUndefined(item)]),
    )
  }
  return value
}

// One-line YAML for a value. Inside a flow collection a scalar is quoted when it has to be,
// which is why `${steps.x.outputs.y}` gets quotes there and stays plain in a block.
export function renderInline(value: unknown, inFlow: boolean): string {
  const clean = withoutUndefined(value)
  if (isCollectionValue(clean)) {
    return stringify(clean, flowOptions).trimEnd()
  }
  if (inFlow) {
    const wrapped = stringify([clean], flowOptions).trimEnd()
    return wrapped.slice(1, -1)
  }
  return stringify(clean, scalarOptions).trimEnd()
}

export function renderKey(key: string): string {
  return stringify(key, scalarOptions).trimEnd()
}

function indentTail(text: string, indent: number): string[] {
  const lines = text.split('\n')
  const pad = ' '.repeat(indent + 2)
  return [lines[0]!, ...lines.slice(1).map((line) => pad + line)]
}

// `key: value` lines of a block mapping at the given indentation.
export function entryLines(
  key: string,
  value: unknown,
  indent: number,
): string[] {
  const pad = ' '.repeat(indent)
  const name = renderKey(key)
  const clean = withoutUndefined(value)
  if (!isCollectionValue(clean) || isEmptyCollection(clean)) {
    const [first, ...rest] = indentTail(renderInline(clean, false), indent)
    return [`${pad}${name}: ${first}`, ...rest]
  }
  if (Array.isArray(clean)) {
    const flowText = renderInline(clean, false)
    const plain = clean.every((item) => !isCollectionValue(item))
    if (plain && pad.length + name.length + 2 + flowText.length <= WIDTH) {
      return [`${pad}${name}: ${flowText}`]
    }
    return [`${pad}${name}:`, ...sequenceLines(clean, indent + 2)]
  }
  const flowText = renderInline(clean, false)
  if (
    !BLOCK_KEYS.has(key) &&
    pad.length + name.length + 2 + flowText.length <= WIDTH
  ) {
    return [`${pad}${name}: ${flowText}`]
  }
  return [
    `${pad}${name}:`,
    ...mappingLines(clean as Record<string, unknown>, indent + 2),
  ]
}

export function mappingLines(
  value: Record<string, unknown>,
  indent: number,
): string[] {
  return defined(value).flatMap(([key, item]) => entryLines(key, item, indent))
}

// `- item` lines of a block sequence at the given indentation.
export function sequenceLines(items: unknown[], indent: number): string[] {
  const pad = ' '.repeat(indent)
  return items.flatMap((item) => {
    const clean = withoutUndefined(item)
    if (isPlainObject(clean) && Object.keys(clean).length > 0) {
      const flowText = renderInline(clean, false)
      if (pad.length + 2 + flowText.length <= WIDTH) {
        return [`${pad}- ${flowText}`]
      }
      const [first, ...rest] = mappingLines(clean, indent + 2)
      return [`${pad}- ${first!.trimStart()}`, ...rest]
    }
    const [first, ...rest] = indentTail(renderInline(clean, false), indent)
    return [`${pad}- ${first}`, ...rest]
  })
}

export const STEP_KEY_ORDER = [
  'id',
  'name',
  'kind',
  'uses',
  'finally',
  'forEach',
  'with',
  'after',
  'when',
  'stopIf',
  'outputs',
  'retry',
  'timeoutSeconds',
  'resources',
] as const

export const FLOW_KEY_ORDER = [
  'format',
  'name',
  'description',
  'target',
  'slice',
  'on',
  'concurrency',
  'params',
  'steps',
] as const

export function inOrder(
  value: Record<string, unknown>,
  order: readonly string[],
): Record<string, unknown> {
  const known = order.filter((key) => key in value)
  const rest = Object.keys(value).filter((key) => !order.includes(key))
  return Object.fromEntries([...known, ...rest].map((key) => [key, value[key]]))
}
