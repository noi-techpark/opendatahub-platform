import { describe, expect, it } from 'vitest'
import { loadFlow } from './document.ts'
import { cycleName } from './graph.ts'
import {
  bundleFlows,
  golden,
  invalidVectors,
  validVectors,
} from '../../test/flows/vectors.ts'

function summarise(text: string) {
  const { graph } = loadFlow(text)
  return {
    order: graph.order ?? [],
    edges: graph.edges.map((edge) => ({
      from: edge.from,
      to: edge.to,
      ...(edge.via === '' ? {} : { via: edge.via }),
    })),
  }
}

function cycleMessages(vector: { path: string }): string[] {
  return (golden(vector as never).problems ?? [])
    .map((problem) => problem.message)
    .filter((message) => message.startsWith('cycle: '))
}

describe('graph parity with the Go engine', () => {
  it.each(validVectors.map((vector) => [vector.name, vector]))(
    'valid/%s has the golden edges and order',
    (_name, vector) => {
      const want = golden(vector)
      expect(summarise(vector.text)).toEqual({
        order: want.order ?? [],
        edges: want.edges ?? [],
      })
      expect(loadFlow(vector.text).graph.cycles).toEqual([])
    },
  )

  it.each(invalidVectors.map((vector) => [vector.name, vector]))(
    'invalid/%s has the golden edges, order and cycles',
    (_name, vector) => {
      const want = golden(vector)
      const flow = loadFlow(vector.text)
      const got = summarise(vector.text)
      if (want.edges || want.order) {
        expect(got).toEqual({
          order: want.order ?? [],
          edges: want.edges ?? [],
        })
      }
      expect(flow.graph.cycles.map(cycleName)).toEqual(cycleMessages(vector))
    },
  )

  it('orders the bundle flows topologically', () => {
    for (const vector of bundleFlows) {
      const { graph } = loadFlow(vector.text)
      const order = graph.order as string[]
      expect(order).toHaveLength(graph.steps.length)
      for (const edge of graph.edges) {
        expect(order.indexOf(edge.from)).toBeLessThan(order.indexOf(edge.to))
      }
    }
  })

  it('names the cycles of the cycle vector like the validator', () => {
    const vector = invalidVectors.find((item) => item.name === 'cycle')!
    const { graph } = loadFlow(vector.text)
    expect(graph.cycles.map(cycleName)).toEqual([
      'cycle: tiles -> write -> summary -> tiles',
      'cycle: loop -> loop',
    ])
    expect(graph.cycles[0]!.edge.path).toBe('steps[1].after[0]')
    expect(graph.order).toBeNull()
  })

  it('does not count stopIf on a step own outputs as a cycle', () => {
    const vector = validVectors.find((item) => item.name === 'projection')!
    const { graph } = loadFlow(vector.text)
    expect(graph.cycles).toEqual([])
    expect(graph.dependencies('project')).toEqual(['inputs'])
  })

  it('knows which steps are finally steps', () => {
    const vector = validVectors.find((item) => item.name === 'finally')!
    const { graph } = loadFlow(vector.text)
    expect(graph.steps.filter((id) => graph.isFinally(id))).toEqual([
      'write',
      'after-write',
    ])
    expect(graph.isFinally('unknown')).toBe(false)
  })

  it('answers the dependency queries of the content flow', () => {
    const vector = validVectors.find((item) => item.name === 'content')!
    const { graph } = loadFlow(vector.text)
    expect(graph.dependencies('write')).toEqual([
      'fetch',
      'descriptions',
      'schema',
      'write-schema',
      'summary',
      'tiles',
    ])
    expect(graph.dependents('fetch')).toEqual([
      'descriptions',
      'schema',
      'write-schema',
      'shapes',
      'geometry',
      'write',
    ])
    expect(graph.descendants('geometry')).toEqual([
      'geometry',
      'summary',
      'tiles',
      'write',
    ])
    expect(graph.descendants('shapes', 'descriptions')).toEqual([
      'descriptions',
      'schema',
      'write-schema',
      'shapes',
      'geometry',
      'summary',
      'tiles',
      'write',
    ])
    expect(graph.ancestors('summary')).toEqual(['fetch', 'shapes', 'geometry'])
  })
})
