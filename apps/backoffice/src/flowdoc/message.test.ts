import { messages, type MessageKey } from '@opendatahub/i18n'
import { describe, expect, it } from 'vitest'
import { connectionRefusal, connect } from './connections.ts'
import { addCondition } from './conditions.ts'
import { FlowEditError, loadFlow } from './document.ts'
import { sayError, type Translate } from './message.ts'
import { setSlice } from './fields.ts'
import { parseRef, RefError } from './ref.ts'

function lookup(tree: unknown, key: string): string | undefined {
  let node = tree
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null) {
      return undefined
    }
    node = (node as Record<string, unknown>)[part]
  }
  return typeof node === 'string' ? node : undefined
}

const t: Translate = (key: MessageKey, values = {}) => {
  const text = lookup(messages.en, key)
  expect(text, key).toBeDefined()
  return text!.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name]))
}

function sentence(message: string): string {
  return message.charAt(0).toUpperCase() + message.slice(1) + '.'
}

const flow = loadFlow(`name: demo
steps:
  - id: a
    kind: builtin
    uses: fetch.http
  - id: b
    kind: builtin
    uses: catalog.enhancement
    after: [a]
`)

function failure(run: () => unknown): FlowEditError {
  try {
    run()
  } catch (error) {
    if (error instanceof FlowEditError) {
      return error
    }
  }
  throw new Error('expected a FlowEditError')
}

describe('sayError', () => {
  it('translates keyed edit errors to their English text', () => {
    const errors = [
      failure(() => setSlice(flow, 'nope')),
      failure(() => addCondition(flow, 'a', 'when', { field: '' })),
      failure(() => addCondition(flow, 'zzz', 'when', { field: 'x' })),
      failure(() => connect(flow, { from: 'a', to: 'b', input: 'x' })),
      failure(() => connect(flow, { from: 'b', to: 'a' })),
      failure(() =>
        connect(flow, { from: 'a', to: 'b', input: 'x', output: 'bad path' }),
      ),
    ]
    for (const error of errors) {
      expect(error.say, error.message).toBeDefined()
      expect(sayError(error, t)).toBe(sentence(error.message))
    }
  })

  it('keeps the reference error words through the connection wrapper', () => {
    const error = failure(() =>
      connect(flow, { from: 'a', to: 'b', input: 'x', output: 'bad path' }),
    )
    expect(error.say?.key).toBe('backoffice.pipelines.flowdoc.refPathInvalid')
    expect(sayError(new RefError('plain'), t)).toBe('plain')
    expect(() => parseRef('')).toThrow(RefError)
  })

  it('hands the refusal of a connection over as an error object', () => {
    const refusal = connectionRefusal(flow, { from: 'b', to: 'a' })
    expect(refusal?.say?.key).toBe('backoffice.pipelines.flowdoc.cycle')
    expect(connectionRefusal(flow, { from: 'a', to: 'b' })).toBeNull()
  })

  it('names the YAML anchors and extra documents', () => {
    const anchored = loadFlow('a: &x 1\nb: *x\nsteps: []\n')
    expect(anchored.unsupportedSay?.key).toBe(
      'backoffice.pipelines.flowdoc.anchorsUnsupported',
    )
    const twice = loadFlow('a: 1\n---\nb: 2\n')
    expect(twice.syntaxProblems[0]!.say?.key).toBe(
      'backoffice.pipelines.flowdoc.syntaxOneDocument',
    )
  })
})
