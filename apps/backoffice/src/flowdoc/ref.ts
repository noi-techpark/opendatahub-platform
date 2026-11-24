import type { EditMessage } from './message.ts'
import { flowSay } from './say.ts'

export interface Ref {
  parts: string[]
}

export type Segment = { text: string } | { ref: Ref }

export class RefError extends Error {
  readonly say: EditMessage | undefined

  constructor(message: string, say?: EditMessage) {
    super(message)
    this.say = say
  }
}

const segmentPattern = /^[A-Za-z0-9_-]+$/

export function refPath(ref: Ref): string {
  return ref.parts.join('.')
}

export function parseRef(path: string): Ref {
  if (path === '') {
    throw new RefError('the reference is empty', flowSay('refEmpty'))
  }
  const parts = path.split('.')
  for (const part of parts) {
    if (!segmentPattern.test(part)) {
      throw new RefError(
        `"${path}" is not a valid reference path`,
        flowSay('refPathInvalid', { path }),
      )
    }
  }
  return { parts }
}

// Splits a string at its `${...}` references; throws RefError on a malformed one.
export function parseTemplate(text: string): Segment[] {
  const segments: Segment[] = []
  let rest = text
  while (rest !== '') {
    const start = rest.indexOf('${')
    if (start < 0) {
      segments.push({ text: rest })
      break
    }
    if (start > 0) {
      segments.push({ text: rest.slice(0, start) })
    }
    const end = rest.slice(start).indexOf('}')
    if (end < 0) {
      const text = rest.slice(start)
      throw new RefError(
        `unterminated reference "${text}"`,
        flowSay('refUnterminated', { text }),
      )
    }
    const inner = rest.slice(start + 2, start + end)
    segments.push({ ref: parseRef(inner.trim()) })
    rest = rest.slice(start + end + 1)
  }
  return segments
}

export function templateRefs(segments: Segment[]): Ref[] {
  const refs: Ref[] = []
  for (const segment of segments) {
    if ('ref' in segment) {
      refs.push(segment.ref)
    }
  }
  return refs
}

// The reference when the whole string is exactly one `${...}`, so the value keeps its type.
export function exactRef(text: string): Ref | null {
  try {
    const segments = parseTemplate(text)
    const only = segments.length === 1 ? segments[0] : undefined
    return only && 'ref' in only ? only.ref : null
  } catch {
    return null
  }
}

export function stepOutputRef(stepId: string, output: string): string {
  return `\${steps.${stepId}.outputs.${output}}`
}
