import { describe, expect, it } from 'vitest'
import { loadFlow } from './document.ts'
import {
  clearLayout,
  dropLayoutNode,
  layoutOf,
  replaceLayout,
  setLayout,
} from './layout.ts'
import { addStep, removeStep, renameStep } from './steps.ts'
import {
  changedLines,
  demo,
  expectClean,
  load,
} from '../../test/flows/fixtures.ts'
import { bundleFlows, validVectors } from '../../test/flows/vectors.ts'

const withLayout = `${demo}layout:
  trigger: {x: 0, y: 40}
  nodes:
    fetch: {x: 340, y: 0}
    schema: {x: 680, y: 0}
`

describe('layoutOf', () => {
  it('reads positions and rounds them', () => {
    const flow = loadFlow(
      `${demo}layout:\n  trigger: {x: 1.4, y: 2}\n  nodes:\n    fetch: {x: 10, y: -20.6}\n    bad: {x: a, y: 1}\n    worse: 4\n`,
    )
    expect(layoutOf(flow)).toEqual({
      trigger: { x: 1, y: 2 },
      nodes: { fetch: { x: 10, y: -21 } },
    })
  })

  it('is empty for a flow without a layout and for a layout that is not a mapping', () => {
    expect(layoutOf(load())).toEqual({ nodes: {} })
    expect(layoutOf(loadFlow(`${demo}layout: 3\n`))).toEqual({ nodes: {} })
  })
})

describe('setLayout', () => {
  it('appends the section as new lines, one line per node', () => {
    const flow = expectClean(
      setLayout(load(), {
        trigger: { x: 0, y: 40 },
        nodes: { fetch: { x: 340, y: 0 }, schema: { x: 680, y: 0 } },
      }),
    )
    expect(flow.text).toBe(withLayout)
    expect(layoutOf(flow)).toEqual({
      trigger: { x: 0, y: 40 },
      nodes: { fetch: { x: 340, y: 0 }, schema: { x: 680, y: 0 } },
    })
  })

  it('moves a node by rewriting only its line', () => {
    const flow = expectClean(
      setLayout(loadFlow(withLayout), { nodes: { fetch: { x: 400, y: 20 } } }),
    )
    expect(changedLines(withLayout, flow.text)).toEqual({
      removed: ['    fetch: {x: 340, y: 0}'],
      added: ['    fetch: {x: 400, y: 20}'],
    })
  })

  it('adds a node below the others and the trigger after the nodes', () => {
    const base = loadFlow(`${demo}layout:\n  nodes:\n    fetch: {x: 0, y: 0}\n`)
    const flow = expectClean(
      setLayout(base, {
        nodes: { write: { x: 10, y: 20 } },
        trigger: { x: -300, y: 0 },
      }),
    )
    expect(flow.text).toBe(
      `${demo}layout:\n  nodes:\n    fetch: {x: 0, y: 0}\n    write: {x: 10, y: 20}\n  trigger: {x: -300, y: 0}\n`,
    )
  })

  it('writes the nodes mapping when only the trigger was there', () => {
    const base = loadFlow(`${demo}layout:\n  trigger: {x: 0, y: 0}\n`)
    const flow = expectClean(
      setLayout(base, { nodes: { fetch: { x: 5, y: 6 } } }),
    )
    expect(flow.text).toBe(
      `${demo}layout:\n  trigger: {x: 0, y: 0}\n  nodes:\n    fetch: {x: 5, y: 6}\n`,
    )
  })

  it('keeps a layout written in flow style and extends it', () => {
    const base = loadFlow(
      `${demo}layout: {nodes: {fetch: {x: 0, y: 0}}, trigger: {x: 1, y: 1}}\n`,
    )
    const flow = expectClean(
      setLayout(base, {
        nodes: { fetch: { x: 9, y: 9 }, write: { x: 1, y: 2 } },
      }),
    )
    expect(layoutOf(flow)).toEqual({
      trigger: { x: 1, y: 1 },
      nodes: { fetch: { x: 9, y: 9 }, write: { x: 1, y: 2 } },
    })
  })

  it('does not touch the text when every position already holds', () => {
    const flow = loadFlow(withLayout)
    expect(setLayout(flow, { nodes: { fetch: { x: 340, y: 0 } } })).toBe(flow)
    expect(setLayout(flow, { trigger: { x: 0.2, y: 40.4 } })).toBe(flow)
    expect(setLayout(flow, {})).toBe(flow)
  })

  it('rounds positions to whole numbers', () => {
    const flow = setLayout(load(), { nodes: { fetch: { x: 10.6, y: -3.2 } } })
    expect(layoutOf(flow).nodes.fetch).toEqual({ x: 11, y: -3 })
  })

  it('replaces a layout that is not a mapping', () => {
    const flow = expectClean(
      setLayout(loadFlow(`${demo}layout:\n`), {
        nodes: { fetch: { x: 1, y: 2 } },
      }),
    )
    expect(layoutOf(flow).nodes.fetch).toEqual({ x: 1, y: 2 })
  })

  it('keeps CRLF line ends', () => {
    const crlf = demo.replace(/\n/g, '\r\n')
    const flow = expectClean(
      setLayout(loadFlow(crlf), { nodes: { fetch: { x: 1, y: 2 } } }),
    )
    expect(flow.text.replace(/\r\n/g, '')).not.toContain('\n')
    expect(flow.text.endsWith('    fetch: {x: 1, y: 2}\r\n')).toBe(true)
  })

  it('appends to a file that does not end with a newline', () => {
    const flow = expectClean(
      setLayout(loadFlow(demo.trimEnd()), { nodes: { fetch: { x: 1, y: 2 } } }),
    )
    expect(flow.text).toBe(
      `${demo.trimEnd()}\nlayout:\n  nodes:\n    fetch: {x: 1, y: 2}`,
    )
  })

  it('refuses a document the editor cannot keep intact', () => {
    expect(() =>
      setLayout(loadFlow('steps: [\n'), { nodes: { a: { x: 0, y: 0 } } }),
    ).toThrow(/YAML/)
  })
})

describe('dropping entries', () => {
  it('removes one node line and keeps the rest', () => {
    const flow = expectClean(dropLayoutNode(loadFlow(withLayout), 'fetch'))
    expect(changedLines(withLayout, flow.text)).toEqual({
      removed: ['    fetch: {x: 340, y: 0}'],
      added: [],
    })
  })

  it('removes the whole section with its last entry', () => {
    const only = `${demo}layout:\n  nodes:\n    fetch: {x: 0, y: 0}\n`
    expect(dropLayoutNode(loadFlow(only), 'fetch').text).toBe(demo)
  })

  it('leaves an unknown step alone', () => {
    const flow = loadFlow(withLayout)
    expect(dropLayoutNode(flow, 'nowhere')).toBe(flow)
  })

  it('clears the section', () => {
    expect(clearLayout(loadFlow(withLayout)).text).toBe(demo)
    const flow = load()
    expect(clearLayout(flow)).toBe(flow)
  })
})

describe('replaceLayout', () => {
  it('sets every position and drops the entries it does not name', () => {
    const flow = expectClean(
      replaceLayout(loadFlow(withLayout), {
        nodes: { fetch: { x: 0, y: 0 }, write: { x: 680, y: 0 } },
      }),
    )
    expect(layoutOf(flow)).toEqual({
      nodes: { fetch: { x: 0, y: 0 }, write: { x: 680, y: 0 } },
    })
    expect(flow.text).not.toContain('trigger')
    expect(flow.text).not.toContain('schema: {x')
  })
})

describe('the steps keep their entries in step', () => {
  it('addStep with a position writes the entry; removeStep takes it away again', () => {
    const added = expectClean(
      addStep(
        load(),
        { id: 'probe', kind: 'builtin', uses: 'probe.http' },
        { position: { x: 40, y: 60 } },
      ),
    )
    expect(layoutOf(added).nodes.probe).toEqual({ x: 40, y: 60 })
    expect(removeStep(added, 'probe').text).toBe(demo)
  })

  it('removeStep drops the entry of the step and nothing else', () => {
    const flow = expectClean(removeStep(loadFlow(withLayout), 'schema'))
    expect(layoutOf(flow).nodes).toEqual({ fetch: { x: 340, y: 0 } })
    expect(flow.text).toContain('trigger: {x: 0, y: 40}')
  })

  it('renameStep renames the entry', () => {
    const flow = expectClean(renameStep(loadFlow(withLayout), 'fetch', 'crawl'))
    expect(layoutOf(flow).nodes).toEqual({
      crawl: { x: 340, y: 0 },
      schema: { x: 680, y: 0 },
    })
  })
})

describe('the shared layout vector', () => {
  const vector = validVectors.find((item) => item.name === 'layout')!

  it('is read as it is written, stale entries included', () => {
    expect(layoutOf(loadFlow(vector.text))).toEqual({
      trigger: { x: -280, y: 0 },
      nodes: {
        fetch: { x: 0, y: 0 },
        summary: { x: 320, y: -40 },
        'renamed-step': { x: 640, y: 0 },
      },
    })
  })

  it('moves a node by its own line and keeps the rest', () => {
    const flow = expectClean(
      setLayout(loadFlow(vector.text), { nodes: { fetch: { x: 100, y: 20 } } }),
    )
    expect(changedLines(vector.text, flow.text)).toEqual({
      removed: ['    fetch: {x: 0, y: 0}'],
      added: ['    fetch: {x: 100, y: 20}'],
    })
  })

  it('drops the entry of a step that is gone when the layout is replaced', () => {
    const flow = expectClean(
      replaceLayout(loadFlow(vector.text), {
        nodes: { fetch: { x: 0, y: 0 }, summary: { x: 320, y: -40 } },
        trigger: { x: -280, y: 0 },
      }),
    )
    expect(changedLines(vector.text, flow.text)).toEqual({
      removed: ['    renamed-step: {x: 640, y: 0}'],
      added: [],
    })
  })
})

describe('every valid vector', () => {
  const all = [...validVectors, ...bundleFlows].filter(
    (vector) => !/^layout:/m.test(vector.text),
  )

  it.each(all.map((vector) => [vector.name, vector]))(
    'takes a layout and gives the text back when it is cleared: %s',
    (_name, vector) => {
      const flow = loadFlow(vector.text)
      const nodes = Object.fromEntries(
        flow.graph.steps.map((id, index) => [id, { x: index * 340, y: 0 }]),
      )
      const placed = expectClean(
        setLayout(flow, { nodes, trigger: { x: -340, y: 0 } }),
      )
      expect(Object.keys(layoutOf(placed).nodes)).toEqual(flow.graph.steps)
      expect(placed.definition?.steps).toEqual(flow.definition?.steps)
      expect(clearLayout(placed).text).toBe(vector.text)
    },
  )

  it.each(all.map((vector) => [vector.name, vector]))(
    'moves one node by changing one line: %s',
    (_name, vector) => {
      const flow = loadFlow(vector.text)
      const nodes = Object.fromEntries(
        flow.graph.steps.map((id, index) => [id, { x: index * 340, y: 0 }]),
      )
      const placed = setLayout(flow, { nodes })
      const first = flow.graph.steps[0]!
      const moved = setLayout(placed, { nodes: { [first]: { x: 7, y: 9 } } })
      const change = changedLines(placed.text, moved.text)
      expect(change.removed).toHaveLength(1)
      expect(change.added).toEqual([`    ${first}: {x: 7, y: 9}`])
    },
  )
})
