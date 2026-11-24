import { describe, expect, it } from 'vitest'
import { loadFlow, serializeFlow } from './document.ts'
import {
  bundleFlows,
  invalidVectors,
  validVectors,
} from '../../test/flows/vectors.ts'

describe('round trip', () => {
  const all = [...validVectors, ...invalidVectors, ...bundleFlows]

  it('finds the shared vectors and the bundle', () => {
    expect(validVectors.length).toBeGreaterThanOrEqual(5)
    expect(invalidVectors.length).toBeGreaterThanOrEqual(15)
    expect(bundleFlows.length).toBeGreaterThanOrEqual(2)
  })

  it.each(all.map((vector) => [vector.name, vector]))(
    'saves %s byte for byte',
    (_name, vector) => {
      expect(serializeFlow(loadFlow(vector.text))).toBe(vector.text)
    },
  )

  it('keeps CRLF line ends and a missing final newline', () => {
    const text = validVectors[0]!.text.replace(/\n/g, '\r\n').trimEnd()
    expect(serializeFlow(loadFlow(text))).toBe(text)
  })

  it('reads the definition of every valid vector', () => {
    for (const vector of [...validVectors, ...bundleFlows]) {
      const flow = loadFlow(vector.text)
      expect(flow.syntaxProblems).toEqual([])
      expect(flow.definition?.format).toBe(1)
      expect(flow.unsupported).toBeNull()
    }
  })

  it('reports syntax problems with a position and refuses to edit', () => {
    const flow = loadFlow('format: 1\nsteps: [\n')
    expect(flow.syntaxProblems.length).toBeGreaterThan(0)
    expect(flow.syntaxProblems[0]!.line).toBeGreaterThan(0)
  })

  it('flags anchors as not editable', () => {
    const vector = invalidVectors.find((item) => item.name === 'anchors')!
    expect(loadFlow(vector.text).unsupported).not.toBeNull()
  })

  it('flags a second document', () => {
    const vector = invalidVectors.find(
      (item) => item.name === 'multi-document',
    )!
    const flow = loadFlow(vector.text)
    expect(flow.syntaxProblems.map((p) => p.message)).toContain(
      'only one YAML document is allowed',
    )
  })

  it('loads an empty text', () => {
    const flow = loadFlow('')
    expect(flow.definition).toBeNull()
    expect(flow.graph.steps).toEqual([])
  })
})
