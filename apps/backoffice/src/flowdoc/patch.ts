import {
  isMap,
  isNode,
  isScalar,
  isSeq,
  type Node,
  type Pair,
  type YAMLMap,
  type YAMLSeq,
} from 'yaml'
import {
  FlowEditError,
  loadFlow,
  nodeAt,
  type FlowDoc,
  type Path,
} from './document.ts'
import {
  entryLines,
  isPlainObject,
  renderInline,
  renderKey,
  sequenceLines,
} from './render.ts'
import { flowSay } from './say.ts'
import type { EditMessage } from './message.ts'

// A text splice: replace [start, end) with text.
export interface Patch {
  start: number
  end: number
  text: string
}

export function commit(flow: FlowDoc, patches: Patch[]): FlowDoc {
  if (patches.length === 0) {
    return flow
  }
  const sorted = patches
    .map((patch, order) => ({ patch, order }))
    .sort((a, b) => a.patch.start - b.patch.start || a.order - b.order)
    .map((item) => item.patch)
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i]!.start < sorted[i - 1]!.end) {
      throw new FlowEditError(
        'invalid',
        'two edits touch the same text',
        flowSay('editsOverlap'),
      )
    }
  }
  let text = flow.text
  for (let i = sorted.length - 1; i >= 0; i--) {
    const { start, end, text: insert } = sorted[i]!
    text = text.slice(0, start) + insert + text.slice(end)
  }
  const next = loadFlow(text)
  if (flow.syntaxProblems.length === 0 && next.syntaxProblems.length > 0) {
    const detail = next.syntaxProblems[0]!.message
    throw new FlowEditError(
      'invalid',
      `the edit would break the YAML: ${detail}`,
      flowSay('editBreaksYaml', { detail }),
    )
  }
  return next
}

function unsupported(message: string, say: EditMessage): FlowEditError {
  return new FlowEditError('unsupported', message, say)
}

export function rangeOf(node: Node): [number, number, number] {
  if (!node.range) {
    throw unsupported(
      'a node has no position in the text',
      flowSay('noPosition'),
    )
  }
  return node.range
}

function keyName(pair: Pair): string {
  return isScalar(pair.key) ? String(pair.key.value) : ''
}

export function findPair(map: YAMLMap, key: string): Pair | undefined {
  return map.items.find((pair) => keyName(pair) === key)
}

export function mapAt(flow: FlowDoc, path: Path): YAMLMap {
  const node = path.length === 0 ? flow.document.contents : nodeAt(flow, path)
  if (!isMap(node)) {
    throw unsupported(
      `expected a mapping at "${path.join('.')}"`,
      flowSay('expectedMapping', { path: path.join('.') }),
    )
  }
  return node
}

export function seqAt(flow: FlowDoc, path: Path): YAMLSeq {
  const node = nodeAt(flow, path)
  if (!isSeq(node)) {
    throw unsupported(
      `expected a list at "${path.join('.')}"`,
      flowSay('expectedList', { path: path.join('.') }),
    )
  }
  return node
}

export function lineStartOf(text: string, offset: number): number {
  return offset <= 0 ? 0 : text.lastIndexOf('\n', offset - 1) + 1
}

function nextLineStartOf(text: string, offset: number): number {
  const index = text.indexOf('\n', offset)
  return index < 0 ? text.length : index + 1
}

function previousLineStart(text: string, start: number): number {
  if (start <= 0) {
    return -1
  }
  if (start < 2) {
    return 0
  }
  return text.lastIndexOf('\n', start - 2) + 1
}

export function columnOf(text: string, offset: number): number {
  return offset - lineStartOf(text, offset)
}

export function indentOfLine(text: string, lineStart: number): number {
  const end = nextLineStartOf(text, lineStart)
  const line = text.slice(lineStart, end)
  return line.length - line.trimStart().length
}

function isBlank(text: string): boolean {
  return text.trim() === ''
}

// End of a node's content, past neither the newline nor the blanks that follow it.
export function contentEnd(text: string, node: Node): number {
  const [start, end] = rangeOf(node)
  let result = end
  while (result > start && /\s/.test(text[result - 1]!)) {
    result--
  }
  return result
}

export function pairEnd(text: string, pair: Pair): number {
  const keyEnd = rangeOf(pair.key as Node)[1]
  if (isNode(pair.value) && pair.value.range) {
    return Math.max(keyEnd, contentEnd(text, pair.value))
  }
  return keyEnd
}

// First line of the comment lines directly above a line, so a removal takes them along.
function attachedStart(text: string, start: number, minIndent: number): number {
  let result = start
  for (;;) {
    const previous = previousLineStart(text, result)
    if (previous < 0) {
      return result
    }
    const line = text.slice(previous, result)
    const indent = line.length - line.trimStart().length
    if (!line.trim().startsWith('#') || indent < minIndent) {
      return result
    }
    result = previous
  }
}

// Also takes the blank lines above a removed block when the line after it is blank too, so a
// removal never leaves a double blank line.
function withBlankLines(text: string, start: number, end: number): number {
  const nextIsBlank =
    end >= text.length || isBlank(text.slice(end, nextLineStartOf(text, end)))
  if (!nextIsBlank) {
    return start
  }
  let result = start
  for (;;) {
    const previous = previousLineStart(text, result)
    if (previous < 0 || !isBlank(text.slice(previous, result))) {
      return result
    }
    result = previous
  }
}

export function insertLinesAfter(
  flow: FlowDoc,
  offset: number,
  lines: string[],
): Patch {
  const index = flow.text.indexOf('\n', offset)
  if (index < 0) {
    const end = flow.text.length
    return { start: end, end, text: flow.eol + lines.join(flow.eol) }
  }
  return {
    start: index + 1,
    end: index + 1,
    text: lines.join(flow.eol) + flow.eol,
  }
}

function insertLinesBefore(
  flow: FlowDoc,
  lineStart: number,
  lines: string[],
): Patch {
  return {
    start: lineStart,
    end: lineStart,
    text: lines.join(flow.eol) + flow.eol,
  }
}

function joinLines(flow: FlowDoc, text: string): string {
  return flow.eol === '\n' ? text : text.replace(/\n/g, flow.eol)
}

function renderValue(
  flow: FlowDoc,
  value: unknown,
  inFlow: boolean,
  indent: number,
): string {
  const rendered = renderInline(value, inFlow)
  if (!rendered.includes('\n')) {
    return rendered
  }
  const pad = ' '.repeat(indent + 2)
  const [first, ...rest] = rendered.split('\n')
  return joinLines(flow, [first, ...rest.map((line) => pad + line)].join('\n'))
}

// Patches that give the pair a new value, keeping everything else on its line.
function replacePairValue(
  flow: FlowDoc,
  pair: Pair,
  value: unknown,
  inFlow: boolean,
): Patch {
  const text = flow.text
  const key = pair.key as Node
  const indent = columnOf(text, rangeOf(key)[0])
  const rendered = renderValue(flow, value, inFlow, indent)
  const colon = text.indexOf(':', rangeOf(key)[1])
  const old = pair.value
  if (
    !isNode(old) ||
    !old.range ||
    (isScalar(old) && old.range[0] === old.range[1])
  ) {
    return { start: colon + 1, end: colon + 1, text: ` ${rendered}` }
  }
  if ((isMap(old) || isSeq(old)) && !old.flow) {
    const lineEnd = text.indexOf('\n', colon)
    const rest = text.slice(colon + 1, lineEnd < 0 ? text.length : lineEnd)
    if (rest.includes('#')) {
      throw unsupported(
        'a comment on the key line blocks replacing its block value',
        flowSay('commentBlocksReplace'),
      )
    }
    return {
      start: colon + 1,
      end: contentEnd(text, old),
      text: ` ${rendered}`,
    }
  }
  return { start: old.range[0], end: contentEnd(text, old), text: rendered }
}

function pairIsOnDashLine(text: string, pair: Pair): boolean {
  const start = rangeOf(pair.key as Node)[0]
  return !isBlank(text.slice(lineStartOf(text, start), start))
}

function removeBlockPair(flow: FlowDoc, map: YAMLMap, index: number): Patch {
  const text = flow.text
  const pair = map.items[index]
  const keyStart = rangeOf(pair!.key as Node)[0]
  const end = nextLineStartOf(text, pairEnd(text, pair!))
  if (pairIsOnDashLine(text, pair!)) {
    const next = map.items[index + 1]
    if (!next) {
      throw unsupported(
        'cannot remove the only key of a list item',
        flowSay('cannotRemoveOnlyKey'),
      )
    }
    const nextStart = rangeOf(next.key as Node)[0]
    if (text.slice(pairEnd(text, pair!), nextStart).includes('#')) {
      throw unsupported(
        'a comment follows the first key of a list item',
        flowSay('commentAfterFirstKey'),
      )
    }
    return { start: keyStart, end: nextStart, text: '' }
  }
  const lineStart = lineStartOf(text, keyStart)
  const start = withBlankLines(
    text,
    attachedStart(text, lineStart, columnOf(text, keyStart)),
    end,
  )
  return { start, end, text: '' }
}

function itemStart(item: unknown): number {
  if (isPairLike(item)) {
    return rangeOf(item.key as Node)[0]
  }
  return rangeOf(item as Node)[0]
}

function itemEnd(text: string, item: unknown): number {
  if (isPairLike(item)) {
    return pairEnd(text, item)
  }
  return contentEnd(text, item as Node)
}

function isPairLike(item: unknown): item is Pair {
  return (
    typeof item === 'object' &&
    item !== null &&
    'key' in item &&
    'value' in item
  )
}

// Removes item `index` of a flow collection together with one neighbouring comma.
function removeFlowItem(flow: FlowDoc, items: unknown[], index: number): Patch {
  const text = flow.text
  const start = itemStart(items[index])
  const end = itemEnd(text, items[index])
  if (items.length === 1) {
    return { start, end, text: '' }
  }
  if (index > 0) {
    return { start: itemEnd(text, items[index - 1]), end, text: '' }
  }
  return { start, end: itemStart(items[1]), text: '' }
}

function canCascade(path: Path): boolean {
  return path.length > 0 && typeof path[path.length - 1] === 'string'
}

export function removeEntry(
  flow: FlowDoc,
  mapPath: Path,
  key: string,
): Patch[] {
  const map = mapAt(flow, mapPath)
  const pair = findPair(map, key)
  if (!pair) {
    return []
  }
  if (map.items.length === 1 && canCascade(mapPath)) {
    return removeEntry(
      flow,
      mapPath.slice(0, -1),
      mapPath[mapPath.length - 1] as string,
    )
  }
  const index = map.items.indexOf(pair)
  if (map.flow) {
    return [removeFlowItem(flow, map.items, index)]
  }
  return [removeBlockPair(flow, map, index)]
}

export function removeItem(
  flow: FlowDoc,
  seqPath: Path,
  index: number,
): Patch[] {
  const seq = seqAt(flow, seqPath)
  if (index < 0 || index >= seq.items.length) {
    return []
  }
  if (seq.items.length === 1 && canCascade(seqPath)) {
    return removeEntry(
      flow,
      seqPath.slice(0, -1),
      seqPath[seqPath.length - 1] as string,
    )
  }
  if (seq.flow) {
    return [removeFlowItem(flow, seq.items, index)]
  }
  const text = flow.text
  const item = seq.items[index] as Node
  const dashLine = lineStartOf(text, rangeOf(item)[0])
  const end = nextLineStartOf(text, contentEnd(text, item))
  const start = withBlankLines(
    text,
    attachedStart(text, dashLine, indentOfLine(text, dashLine)),
    end,
  )
  return [{ start, end, text: '' }]
}

export function addEntry(
  flow: FlowDoc,
  mapPath: Path,
  key: string,
  value: unknown,
  order?: readonly string[],
): Patch[] {
  const map = mapAt(flow, mapPath)
  const text = flow.text
  if (map.flow) {
    const rendered = `${renderKey(key)}: ${renderInline(value, true)}`
    if (map.items.length === 0) {
      const start = rangeOf(map)[0] + 1
      return [{ start, end: start, text: rendered }]
    }
    const last = map.items[map.items.length - 1]
    const end = pairEnd(text, last!)
    return [{ start: end, end, text: `, ${rendered}` }]
  }
  if (map.items.length === 0) {
    throw unsupported(
      'cannot add to an empty block mapping',
      flowSay('cannotAddToEmptyMapping'),
    )
  }
  const indent = columnOf(text, rangeOf(map.items[0]!.key as Node)[0])
  let previous = map.items[map.items.length - 1]
  const rank = order ? order.indexOf(key) : -1
  if (order && rank >= 0) {
    let best = -1
    for (const pair of map.items) {
      const other = order.indexOf(keyName(pair))
      if (other >= 0 && other < rank && other > best) {
        best = other
        previous = pair
      }
    }
  }
  return [
    insertLinesAfter(
      flow,
      pairEnd(text, previous!),
      entryLines(key, value, indent),
    ),
  ]
}

export function setEntry(
  flow: FlowDoc,
  mapPath: Path,
  key: string,
  value: unknown,
  order?: readonly string[],
): Patch[] {
  const map = mapAt(flow, mapPath)
  const pair = findPair(map, key)
  if (!pair) {
    return addEntry(flow, mapPath, key, value, order)
  }
  return [replacePairValue(flow, pair, value, map.flow === true)]
}

export function addItem(
  flow: FlowDoc,
  seqPath: Path,
  value: unknown,
  index?: number,
): Patch[] {
  const seq = seqAt(flow, seqPath)
  const text = flow.text
  const at =
    index === undefined ? seq.items.length : Math.min(index, seq.items.length)
  if (seq.flow) {
    const rendered = renderInline(value, true)
    if (seq.items.length === 0) {
      const start = rangeOf(seq)[0] + 1
      return [{ start, end: start, text: rendered }]
    }
    if (at < seq.items.length) {
      const start = itemStart(seq.items[at])
      return [{ start, end: start, text: `${rendered}, ` }]
    }
    const end = itemEnd(text, seq.items[seq.items.length - 1])
    return [{ start: end, end, text: `, ${rendered}` }]
  }
  if (seq.items.length === 0) {
    throw unsupported(
      'cannot add to an empty block list',
      flowSay('cannotAddToEmptyList'),
    )
  }
  const first = rangeOf(seq.items[0] as Node)[0]
  const dashLine = lineStartOf(text, first)
  const indent = indentOfLine(text, dashLine)
  const lines = sequenceLines([value], indent)
  if (at < seq.items.length) {
    const line = lineStartOf(text, rangeOf(seq.items[at] as Node)[0])
    return [insertLinesBefore(flow, attachedStart(text, line, indent), lines)]
  }
  const last = seq.items[seq.items.length - 1] as Node
  return [insertLinesAfter(flow, contentEnd(text, last), lines)]
}

// Replaces item `index` in place.
export function replaceItem(
  flow: FlowDoc,
  seqPath: Path,
  index: number,
  value: unknown,
): Patch[] {
  const seq = seqAt(flow, seqPath)
  const item = seq.items[index] as Node
  const rendered = renderInline(value, seq.flow === true)
  return [
    {
      start: rangeOf(item)[0],
      end: contentEnd(flow.text, item),
      text: rendered,
    },
  ]
}

export function plainAt(flow: FlowDoc, path: Path): unknown {
  const node = nodeAt(flow, path)
  return isNode(node) ? node.toJS(flow.document) : undefined
}

export function deepEqual(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => deepEqual(item, b[i]))
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keys = Object.keys(a).filter((key) => a[key] !== undefined)
    const other = Object.keys(b).filter((key) => b[key] !== undefined)
    return (
      keys.length === other.length &&
      keys.every((key) => deepEqual(a[key], b[key]))
    )
  }
  return a === b
}

// Sets the given keys of the mapping at path and removes those given as undefined, one change
// at a time so each lands where the key order says.
export function setFields(
  flow: FlowDoc,
  path: Path,
  fields: Record<string, unknown>,
  order?: readonly string[],
): FlowDoc {
  let current = flow
  for (const [key, value] of Object.entries(fields)) {
    const map = mapAt(current, path)
    const pair = findPair(map, key)
    if (value === undefined) {
      current = commit(current, removeEntry(current, path, key))
      continue
    }
    if (pair && deepEqual(plainAt(current, [...path, key]), value)) {
      continue
    }
    current = commit(current, setEntry(current, path, key, value, order))
  }
  return current
}

// Makes the list at path equal to `items`, touching only the entries that differ.
export function syncItems(
  flow: FlowDoc,
  path: Path,
  items: unknown[],
  parent: { map: Path; key: string; order?: readonly string[] },
): FlowDoc {
  const existing = nodeAt(flow, path)
  if (!isSeq(existing)) {
    if (items.length === 0) {
      return flow
    }
    return commit(
      flow,
      setEntry(flow, parent.map, parent.key, items, parent.order),
    )
  }
  let current = flow
  const currentValues = plainAt(flow, path) as unknown[]
  const shared = Math.min(currentValues.length, items.length)
  for (let i = 0; i < shared; i++) {
    if (!deepEqual(currentValues[i], items[i])) {
      current = commit(current, replaceItem(current, path, i, items[i]))
    }
  }
  for (let i = currentValues.length - 1; i >= items.length; i--) {
    current = commit(current, removeItem(current, path, i))
  }
  for (let i = shared; i < items.length; i++) {
    current = commit(current, addItem(current, path, items[i]))
  }
  return current
}
