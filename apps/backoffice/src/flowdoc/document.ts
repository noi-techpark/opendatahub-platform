import {
  LineCounter,
  isAlias,
  isNode,
  isScalar,
  parseAllDocuments,
  parseDocument,
  visit,
  type Document,
  type Node,
} from 'yaml'
import { StepGraph, buildGraph } from './graph.ts'
import type { EditMessage } from './message.ts'
import { flowSay } from './say.ts'

export type EditErrorCode =
  'unsupported' | 'not-found' | 'duplicate' | 'invalid' | 'cycle' | 'referenced'

export class FlowEditError extends Error {
  readonly code: EditErrorCode
  readonly say: EditMessage | undefined

  constructor(code: EditErrorCode, message: string, say?: EditMessage) {
    super(message)
    this.code = code
    this.say = say
  }
}

export interface SyntaxProblem {
  message: string
  say?: EditMessage
  line: number
  column: number
}

export type Path = (string | number)[]

// A flow's YAML text with its parsed document. The text is the only thing that is ever saved:
// edits splice it and parse again, so nothing the author wrote is reformatted.
export interface FlowDoc {
  readonly text: string
  readonly document: Document.Parsed
  // The plain value of the first document; null when the text is not YAML or not a mapping.
  readonly definition: Record<string, unknown> | null
  readonly graph: StepGraph
  readonly syntaxProblems: SyntaxProblem[]
  // Set when the document uses what edits cannot keep intact (anchors and aliases).
  readonly unsupported: string | null
  readonly unsupportedSay?: EditMessage
  readonly eol: '\n' | '\r\n'
  readonly lines: LineCounter
}

function usesAnchors(document: Document.Parsed): boolean {
  let found = false
  visit(document, {
    Node(_key, node) {
      if (isAlias(node) || (isNode(node) && 'anchor' in node && node.anchor)) {
        found = true
        return visit.BREAK
      }
      return undefined
    },
  })
  return found
}

function plainDefinition(
  document: Document.Parsed,
): Record<string, unknown> | null {
  try {
    const value = document.toJS({ maxAliasCount: -1 }) as unknown
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      return value as Record<string, unknown>
    }
  } catch {
    return null
  }
  return null
}

export function loadFlow(text: string): FlowDoc {
  const lines = new LineCounter()
  const documents = parseAllDocuments(text, { lineCounter: lines })
  const document =
    (documents[0] as Document.Parsed | undefined) ??
    parseDocument(text, { lineCounter: lines })
  const syntaxProblems: SyntaxProblem[] = []
  for (const error of document.errors) {
    const position = error.linePos?.[0]
    syntaxProblems.push({
      message: error.message,
      line: position?.line ?? 1,
      column: position?.col ?? 1,
    })
  }
  if (documents.length > 1) {
    const extra = documents[1]
    const offset = extra!.contents?.range?.[0] ?? 0
    const position = lines.linePos(offset)
    syntaxProblems.push({
      message: 'only one YAML document is allowed',
      say: flowSay('syntaxOneDocument'),
      line: position.line,
      column: position.col,
    })
  }
  const definition = plainDefinition(document)
  const anchored = usesAnchors(document)
  return {
    text,
    document,
    definition,
    graph: buildGraph(definition),
    syntaxProblems,
    unsupported: anchored ? 'the flow uses YAML anchors or aliases' : null,
    unsupportedSay: anchored ? flowSay('anchorsUnsupported') : undefined,
    eol: text.includes('\r\n') ? '\r\n' : '\n',
    lines,
  }
}

// What the editor saves: the text as it is, byte for byte.
export function serializeFlow(flow: FlowDoc): string {
  return flow.text
}

export function nodeAt(flow: FlowDoc, path: Path): Node | null {
  const node = flow.document.getIn(path, true)
  return isNode(node) ? node : null
}

// Line and column (1-based) where the value at path starts.
export function locate(
  flow: FlowDoc,
  path: Path,
): { line: number; column: number } | null {
  const node = nodeAt(flow, path)
  if (!node?.range) {
    return null
  }
  const position = flow.lines.linePos(node.range[0])
  return { line: position.line, column: position.col }
}

export function scalarString(node: Node | null | undefined): string | null {
  return isScalar(node) && typeof node.value === 'string' ? node.value : null
}

export function stepIndex(flow: FlowDoc, id: string): number {
  const steps = flow.definition?.steps
  if (!Array.isArray(steps)) {
    return -1
  }
  return steps.findIndex(
    (step) =>
      typeof step === 'object' &&
      step !== null &&
      (step as Record<string, unknown>).id === id,
  )
}

export function assertEditable(flow: FlowDoc): void {
  if (flow.syntaxProblems.length > 0) {
    const problem = flow.syntaxProblems[0]
    throw new FlowEditError(
      'unsupported',
      `the YAML has errors: ${problem!.message}`,
      flowSay('yamlErrors', { detail: problem!.message }),
    )
  }
  if (flow.unsupported !== null) {
    throw new FlowEditError(
      'unsupported',
      flow.unsupported,
      flow.unsupportedSay,
    )
  }
  if (flow.definition === null) {
    throw new FlowEditError(
      'unsupported',
      'the flow is not a mapping',
      flowSay('notMapping'),
    )
  }
}

export function requireStep(flow: FlowDoc, id: string): number {
  const index = stepIndex(flow, id)
  if (index < 0) {
    throw new FlowEditError(
      'not-found',
      `the flow has no step "${id}"`,
      flowSay('noStep', { id }),
    )
  }
  return index
}
