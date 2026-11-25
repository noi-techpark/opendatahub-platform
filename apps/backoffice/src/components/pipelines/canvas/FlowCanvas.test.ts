import {
  DOMWrapper,
  flushPromises,
  mount,
  type VueWrapper,
} from '@vue/test-utils'
import { VueFlow } from '@xyflow/vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, shallowRef } from 'vue'
import {
  layoutOf,
  loadFlow,
  setLayout,
  type FlowDoc,
} from '../../../flowdoc/index.ts'
import { validVectors } from '../../../../test/flows/vectors.ts'
import FlowCanvas from './FlowCanvas.vue'
import { PICKER_DRAG_TYPE } from './palette.ts'
import { contentFlow, stepTypes } from '../../../../test/canvas.ts'

let mounted: VueWrapper | undefined

const twoSteps = loadFlow(`format: 1
name: two
target: distribution
steps:
  - id: fetch
    kind: builtin
    uses: fetch.crawl
    with: {url: "\${distribution.accessURL}"}
  - id: write
    kind: builtin
    uses: write.enhancement
`)

afterEach(() => {
  mounted?.unmount()
  mounted = undefined
})

async function settle() {
  for (let round = 0; round < 4; round++) {
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}

async function open(
  props: Record<string, unknown> = {},
  initial: FlowDoc = contentFlow(),
) {
  const flow = shallowRef(initial)
  const changes: FlowDoc[] = []
  const selects: string[] = []
  const opens: string[] = []
  mounted = mount(
    defineComponent({
      setup: () => () =>
        h(FlowCanvas, {
          flow: flow.value,
          stepTypes,
          scripts: [{ name: 'content.geometry', language: 'python' }],
          ...props,
          'onUpdate:flow': (next: FlowDoc) => {
            changes.push(next)
            flow.value = next
          },
          onSelect: (id: string) => selects.push(id),
          onOpen: (id: string) => opens.push(id),
        }),
    }),
    { attachTo: document.body },
  )
  await settle()
  return { wrapper: mounted, flow, changes, selects, opens }
}

// The dialogs are teleported out of the canvas, to the end of the page.
function openDialog() {
  return new DOMWrapper(
    document.body.querySelector(
      '[role="dialog"][data-state="open"]',
    ) as Element,
  )
}

function canvas(wrapper: VueWrapper) {
  return wrapper.findComponent(VueFlow)
}

function canvasProp(wrapper: VueWrapper, name: 'nodes' | 'edges'): unknown {
  return (canvas(wrapper).props() as Record<string, unknown>)[name]
}

function stepNode(wrapper: VueWrapper, id: string) {
  const found = wrapper.find(`.vue-flow__node[data-id="${id}"]`)
  if (!found.exists()) throw new Error(`no node ${id}`)
  return found
}

async function select(wrapper: VueWrapper, id: string) {
  canvas(wrapper).vm.$emit('selectionChange', {
    nodes: [{ id }],
    edges: [],
  })
  await settle()
}

async function drag(wrapper: VueWrapper, from: string, to: string) {
  canvas(wrapper).vm.$emit('connect', {
    source: from,
    sourceHandle: 'out',
    target: to,
    targetHandle: 'in',
  })
  await settle()
}

async function confirmDelete() {
  const dialog = openDialog()
  const confirm = dialog
    .findAll('button')
    .find((item) => item.text() === 'Delete step')
  await confirm!.trigger('click')
  await settle()
}

function message(wrapper: VueWrapper) {
  return wrapper.find('[data-testid="canvas-message"]')
}

function button(wrapper: VueWrapper, label: string) {
  const buttons = wrapper.findAll('button')
  const found =
    buttons.find((item) => item.attributes('aria-label') === label) ??
    buttons.find(
      (item) =>
        item.text().includes(label) ||
        item.attributes('aria-label')?.includes(label),
    )
  if (!found) throw new Error(`no button ${label}`)
  return found
}

describe('drawing a flow', () => {
  it('draws a node per step with its title large, its id small and its badges', async () => {
    const { wrapper } = await open()
    expect(wrapper.findAll('.vue-flow__node')).toHaveLength(9)
    const fetch = stepNode(wrapper, 'fetch')
    expect(fetch.find('.flow-heading').text()).toBe('Download all pages')
    expect(fetch.text()).toContain('fetch')
    expect(fetch.text()).not.toContain('fetch.crawl')
    expect(stepNode(wrapper, 'fetch').text()).toContain('stop if 1')
    expect(stepNode(wrapper, 'tiles').text()).toContain('when 2')
    expect(stepNode(wrapper, 'geometry').find('.flow-heading').text()).toBe(
      'content.geometry',
    )
  })

  it('draws a run-order handle on each side and a typed socket for each shown port', async () => {
    const { wrapper } = await open()
    for (const id of ['fetch', 'geometry', 'write']) {
      const node = stepNode(wrapper, id)
      const order = node.findAll('.flow-handle-order')
      expect(order).toHaveLength(2)
      expect(order.map((item) => item.attributes('data-handleid'))).toEqual([
        'in',
        'out',
      ])
    }
    const fetch = stepNode(wrapper, 'fetch')
    expect(
      fetch
        .findAll('.socket-cell-out')
        .map((item) => item.attributes('data-output')),
    ).toEqual(['records', 'changed', 'sourceVersion'])
    expect(
      fetch
        .find('[data-output="records"] .vue-flow__handle')
        .attributes('data-handleid'),
    ).toBe('out:records')
  })

  it('gives every socket a shape as well as a colour', async () => {
    const { wrapper } = await open()
    const fetch = stepNode(wrapper, 'fetch')
    const kinds = fetch
      .findAll('.socket-cell-out .socket-glyph')
      .map((item) => item.classes().find((c) => c.startsWith('socket-glyph-')))
    expect(kinds).toEqual([
      'socket-glyph-file',
      'socket-glyph-boolean',
      'socket-glyph-string',
    ])
    const shapes = new Set(
      fetch
        .findAll('.socket-cell-out .socket-glyph path')
        .map((item) => item.attributes('d')),
    )
    expect(shapes.size).toBe(3)
  })

  it('folds the sockets nobody uses into +N more and expands them', async () => {
    const { wrapper } = await open()
    const fetch = stepNode(wrapper, 'fetch')
    const more = fetch.find('[data-testid="more-sockets"]')
    expect(more.text()).toBe('+3 more')
    expect(fetch.findAll('.socket-cell-in')).toHaveLength(0)
    await more.trigger('click')
    await settle()
    const open2 = stepNode(wrapper, 'fetch')
    expect(
      open2
        .findAll('.socket-cell-in')
        .map((item) => item.attributes('data-input')),
    ).toEqual(['url', 'pageSize', 'compareWith'])
    expect(open2.find('[data-testid="more-sockets"]').text()).toBe('Show fewer')
    expect(
      open2.find('[data-testid="more-sockets"]').attributes('aria-expanded'),
    ).toBe('true')
  })

  it('shows an input that takes a default as pre-wired, not missing', async () => {
    const { wrapper } = await open()
    await stepNode(wrapper, 'fetch')
      .find('[data-testid="more-sockets"]')
      .trigger('click')
    await settle()
    const url = stepNode(wrapper, 'fetch').find('[data-input="url"]')
    expect(url.text()).toContain('from distribution · access URL')
    expect(url.find('.is-needed').exists()).toBe(false)
  })

  it('draws a wire between the two sockets and a run-order line for the rest', async () => {
    const { wrapper } = await open()
    const edges = canvasProp(wrapper, 'edges') as {
      id: string
      source: string
      target: string
      sourceHandle: string
      targetHandle: string
    }[]
    const ids = edges.map((edge) => edge.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(edges).toContainEqual(
      expect.objectContaining({
        source: 'fetch',
        sourceHandle: 'out:records',
        target: 'geometry',
        targetHandle: 'in:records',
      }),
    )
    const order = edges.filter((edge) => edge.sourceHandle === 'out')
    expect(order.length).toBeGreaterThan(0)
  })

  it('tells each kind of step by an icon', async () => {
    const { wrapper } = await open()
    expect(stepNode(wrapper, 'geometry').find('.node-icon').exists()).toBe(true)
    expect(stepNode(wrapper, 'fetch').find('.node-icon').classes()).toContain(
      'text-ink',
    )
    expect(
      stepNode(wrapper, 'geometry').find('.node-icon').classes(),
    ).toContain('text-success')
  })

  it('marks a finally step with a badge and a style of its own', async () => {
    const { wrapper } = await open()
    const write = stepNode(wrapper, 'write')
    expect(write.find('.is-finally').exists()).toBe(true)
    expect(write.find('[data-testid="finally-badge"]').text()).toBe('finally')
    expect(write.attributes('aria-label')).toContain('finally step')
    const fetch = stepNode(wrapper, 'fetch')
    expect(fetch.find('.is-finally').exists()).toBe(false)
    expect(fetch.find('[data-testid="finally-badge"]').exists()).toBe(false)
  })

  it('stacks the node of a forEach step and says how many items it ran for', async () => {
    const vector = validVectors.find((item) => item.name === 'foreach')!
    const { wrapper } = await open(
      {
        statuses: [
          { stepId: 'feed', status: 'running', attempts: 1, items: 5 },
        ],
      },
      loadFlow(vector.text),
    )
    const feed = stepNode(wrapper, 'feed')
    expect(feed.find('.is-stacked').exists()).toBe(true)
    expect(feed.find('[data-testid="foreach-badge"]').text()).toContain(
      '5 × per feed',
    )
    expect(feed.attributes('aria-label')).toContain(
      'runs once for each feed of ${steps.discover.outputs.feeds}, up to 4 at a time',
    )
    expect(stepNode(wrapper, 'discover').find('.is-stacked').exists()).toBe(
      false,
    )
    expect(
      (
        canvasProp(wrapper, 'edges') as { source: string; target: string }[]
      ).filter((edge) => edge.source === 'discover' && edge.target === 'feed'),
    ).toHaveLength(1)
  })

  it('gives each node an accessible name and a place in the tab order', async () => {
    const { wrapper } = await open()
    const tiles = stepNode(wrapper, 'tiles')
    expect(tiles.attributes('aria-label')).toContain(
      'Publish the map layer, step tiles',
    )
    expect(tiles.attributes('aria-label')).toContain(
      'runs when 2 conditions hold',
    )
    expect(tiles.attributes('tabindex')).toBe('0')
  })

  it('draws a dependency solid and a condition-only edge dashed', async () => {
    const { wrapper } = await open(
      {},
      loadFlow(`format: 1
name: gate
target: distribution
steps:
  - id: fetch
    kind: builtin
    uses: fetch.crawl
  - id: write
    kind: builtin
    uses: write.enhancement
    when:
      - {field: steps.fetch.outputs.changed, equals: true}
  - id: after
    after: [fetch]
    kind: builtin
    uses: write.enhancement
`),
    )
    const edges = canvasProp(wrapper, 'edges') as {
      source: string
      target: string
      class: string
    }[]
    const between = (to: string) => edges.find((edge) => edge.target === to)!
    expect(between('write').class).toContain('flow-edge-condition')
    expect(between('write').class).toContain('is-dashed')
    expect(between('after').class).toContain('flow-edge-dependency')
    expect(between('after').class).not.toContain('is-dashed')
  })
})

describe('positions', () => {
  it('places the steps it has no position for, and writes nothing back', async () => {
    const { wrapper, changes } = await open()
    const nodes = canvasProp(wrapper, 'nodes') as {
      id: string
      position: { x: number; y: number }
    }[]
    const x = (id: string) => nodes.find((node) => node.id === id)!.position.x
    expect(x('fetch')).toBeLessThan(x('geometry'))
    expect(x('geometry')).toBeLessThan(x('tiles'))
    expect(x('tiles')).toBeLessThan(x('write'))
    expect(changes).toEqual([])
  })

  it('draws a node where the document says, and the rest by itself', async () => {
    const placed = setLayout(contentFlow(), {
      nodes: { fetch: { x: 500, y: 40 }, write: { x: -200, y: 80 } },
    })
    const { wrapper } = await open({}, placed)
    const nodes = canvasProp(wrapper, 'nodes') as {
      id: string
      position: { x: number; y: number }
    }[]
    const at = (id: string) => nodes.find((node) => node.id === id)!.position
    expect(at('fetch')).toEqual({ x: 500, y: 40 })
    expect(at('write')).toEqual({ x: -200, y: 80 })
    expect(at('geometry')).not.toEqual({ x: 0, y: 0 })
  })

  it('pins every node where it is on screen with the first position it writes', async () => {
    const { wrapper, changes } = await open()
    const nodes = canvasProp(wrapper, 'nodes') as { id: string }[]
    canvas(wrapper).vm.$emit('nodeDragStop', {
      nodes: [{ id: 'geometry', position: { x: 612, y: 197 } }],
    })
    await settle()
    expect(changes).toHaveLength(1)
    const layout = layoutOf(changes[0]!)
    expect(layout.nodes.geometry).toEqual({ x: 620, y: 200 })
    expect(Object.keys(layout.nodes).sort()).toEqual(
      nodes.map((node) => node.id).sort(),
    )
    expect(changes[0]!.text).toContain('\nlayout:\n  nodes:\n')
  })

  it('rewrites only the line of a node it moves once the layout exists', async () => {
    const { wrapper, changes } = await open()
    canvas(wrapper).vm.$emit('nodeDragStop', {
      nodes: [{ id: 'geometry', position: { x: 600, y: 200 } }],
    })
    await settle()
    canvas(wrapper).vm.$emit('nodeDragStop', {
      nodes: [{ id: 'geometry', position: { x: 640, y: 240 } }],
    })
    await settle()
    expect(changes).toHaveLength(2)
    const before = changes[0]!.text.split('\n')
    const after = changes[1]!.text.split('\n')
    const different = after.filter((line, index) => line !== before[index])
    expect(different).toEqual(['    geometry: {x: 640, y: 240}'])
  })

  it('writes nothing when a node is dropped where it was', async () => {
    const placed = setLayout(contentFlow(), {
      nodes: { fetch: { x: 500, y: 40 } },
    })
    const { wrapper, changes } = await open({}, placed)
    canvas(wrapper).vm.$emit('nodeDragStop', {
      nodes: [{ id: 'fetch', position: { x: 500, y: 40 } }],
    })
    await settle()
    expect(changes).toEqual([])
  })

  it('does not move anything of a read-only canvas', async () => {
    const { wrapper, changes } = await open({ readonly: true })
    canvas(wrapper).vm.$emit('nodeDragStop', {
      nodes: [{ id: 'fetch', position: { x: 500, y: 40 } }],
    })
    await settle()
    expect(changes).toEqual([])
  })

  it('arranges every node with the automatic layout and writes it', async () => {
    const placed = setLayout(contentFlow(), {
      nodes: { fetch: { x: 5000, y: 4000 }, gone: { x: 1, y: 1 } },
    })
    const { wrapper, changes } = await open({}, placed)
    await wrapper.find('[data-testid="auto-arrange"]').trigger('click')
    await vi.waitFor(() => expect(changes).toHaveLength(1))
    const layout = layoutOf(changes[0]!)
    expect(layout.nodes.gone).toBeUndefined()
    expect(layout.nodes.fetch!.x).toBeLessThan(5000)
    expect(layout.nodes.fetch!.x).toBeLessThan(layout.nodes.geometry!.x)
    expect(Object.keys(layout.nodes)).toHaveLength(9)
  })
})

describe('the trigger node', () => {
  const trigger = {
    lines: ['Rule: Open Data Hub content, every day'],
    empty: false,
  }

  it('is the first node and says when the flow runs', async () => {
    const { wrapper } = await open({ trigger })
    const nodes = canvasProp(wrapper, 'nodes') as { id: string }[]
    expect(nodes[0]!.id).toBe('@trigger')
    const node = stepNode(wrapper, '@trigger')
    expect(node.text()).toContain('Rule: Open Data Hub content, every day')
    expect(node.attributes('aria-label')).toContain('Trigger')
  })

  it('starts the steps that wait for nothing', async () => {
    const { wrapper } = await open({ trigger })
    const edges = canvasProp(wrapper, 'edges') as {
      source: string
      target: string
      class: string
      selectable: boolean
    }[]
    const started = edges.filter((edge) => edge.source === '@trigger')
    expect(started.map((edge) => edge.target)).toContain('fetch')
    expect(
      started.every((edge) => edge.class.includes('flow-edge-trigger')),
    ).toBe(true)
    expect(started.some((edge) => edge.selectable)).toBe(false)
    expect(started.map((edge) => edge.target)).not.toContain('geometry')
  })

  it('says so when nothing starts the flow', async () => {
    const { wrapper } = await open({ trigger: { lines: [], empty: true } })
    expect(stepNode(wrapper, '@trigger').text()).toContain(
      'Nothing starts this flow yet',
    )
  })

  it('reports the selection and can be moved like a step', async () => {
    const { wrapper, selects, changes } = await open({ trigger })
    await select(wrapper, '@trigger')
    expect(selects).toEqual(['@trigger'])
    canvas(wrapper).vm.$emit('nodeDragStop', {
      nodes: [{ id: '@trigger', position: { x: -300, y: 60 } }],
    })
    await settle()
    expect(layoutOf(changes[0]!).trigger).toEqual({ x: -300, y: 60 })
  })

  it('is not drawn without a summary', async () => {
    const { wrapper } = await open()
    expect(wrapper.find('.vue-flow__node[data-id="@trigger"]').exists()).toBe(
      false,
    )
  })
})

describe('problems on the nodes', () => {
  it('shows how many problems a step has and says it in its name', async () => {
    const { wrapper } = await open({ problems: { tiles: 2 } })
    const tiles = stepNode(wrapper, 'tiles')
    expect(tiles.find('[data-testid="node-problems"]').text()).toBe('2')
    expect(tiles.attributes('aria-label')).toContain('2 problems')
    expect(tiles.find('.has-problems').exists()).toBe(true)
    expect(
      stepNode(wrapper, 'fetch').find('[data-testid="node-problems"]').exists(),
    ).toBe(false)
  })
})

describe('connecting steps by drag', () => {
  it('makes the step wait, fills the inputs the output names and opens its details', async () => {
    const { wrapper, changes, opens } = await open({}, twoSteps)
    await drag(wrapper, 'fetch', 'write')
    expect(changes).toHaveLength(1)
    expect(changes[0]!.text).toMatch(/after: \[fetch\]/)
    expect(changes[0]!.text).toContain(
      'records: ${steps.fetch.outputs.records}',
    )
    expect(message(wrapper).text()).toBe(
      'write now waits for fetch and filled Records from what comes before.',
    )
    expect(opens).toEqual(['write'])
  })

  it('adds after for a step with nothing to map', async () => {
    const { wrapper, changes } = await open()
    await drag(wrapper, 'shapes', 'summary')
    expect(changes[0]!.text).toMatch(/id: summary[\s\S]*after: \[shapes\]/)
    expect(changes[0]!.graph.dependencies('summary')).toContain('shapes')
  })

  it('refuses a connection that would close a cycle and names it', async () => {
    const { wrapper, changes } = await open()
    await drag(wrapper, 'geometry', 'fetch')
    expect(changes).toEqual([])
    expect(message(wrapper).attributes('role')).toBe('alert')
    expect(message(wrapper).text()).toBe('Cycle: fetch -> geometry -> fetch.')
  })

  it('refuses a step that would wait for a finally step', async () => {
    const { wrapper, changes } = await open()
    await drag(wrapper, 'write', 'fetch')
    expect(changes).toEqual([])
    expect(message(wrapper).attributes('role')).toBe('alert')
    expect(message(wrapper).text()).toContain(
      'Step "write" is a finally step and runs after every other step',
    )
  })

  it('says so when the step already waits for the other', async () => {
    const { wrapper, changes } = await open()
    await drag(wrapper, 'write-schema', 'write')
    expect(changes).toEqual([])
    expect(message(wrapper).text()).toBe(
      'write already waits for write-schema.',
    )
  })

  it('refuses a step depending on itself', async () => {
    const { wrapper, changes } = await open()
    await drag(wrapper, 'fetch', 'fetch')
    expect(changes).toEqual([])
    expect(message(wrapper).text()).toContain('cannot depend on itself')
  })

  it('ignores a connection that starts at the trigger', async () => {
    const { wrapper, changes } = await open({
      trigger: { lines: ['x'], empty: false },
    })
    await drag(wrapper, '@trigger', 'summary')
    expect(changes).toEqual([])
  })

  it('explains an edit the document cannot take', async () => {
    const broken = loadFlow('steps: [unclosed')
    const { wrapper, changes } = await open({}, broken)
    await drag(wrapper, 'a', 'b')
    expect(changes).toEqual([])
    expect(message(wrapper).attributes('role')).toBe('alert')
  })
})

describe('connecting a connection dropped on the body of a step', () => {
  function stubElementAt(wrapper: VueWrapper, id: string | undefined) {
    const element = id ? stepNode(wrapper, id).element : document.body
    Object.defineProperty(document, 'elementFromPoint', {
      value: () => element,
      configurable: true,
    })
  }

  afterEach(() => {
    Reflect.deleteProperty(document, 'elementFromPoint')
  })

  async function dropOn(wrapper: VueWrapper, from: string, on?: string) {
    canvas(wrapper).vm.$emit('connectStart', {
      nodeId: from,
      handleId: 'out',
      handleType: 'source',
    })
    stubElementAt(wrapper, on)
    canvas(wrapper).vm.$emit('connectEnd', {
      event: { clientX: 10, clientY: 10 },
      connectionState: { isValid: false },
    })
    await settle()
  }

  it('makes that step wait for the one it started at', async () => {
    const { wrapper, changes } = await open()
    await dropOn(wrapper, 'shapes', 'summary')
    expect(changes).toHaveLength(1)
    expect(changes[0]!.graph.dependencies('summary')).toContain('shapes')
    expect(message(wrapper).text()).toBe('summary now waits for shapes.')
  })

  it('does nothing on empty canvas, on the step it started at, or after a drop on a handle', async () => {
    const { wrapper, changes } = await open()
    await dropOn(wrapper, 'shapes')
    await dropOn(wrapper, 'shapes', 'shapes')
    canvas(wrapper).vm.$emit('connectStart', {
      nodeId: 'shapes',
      handleId: 'out',
      handleType: 'source',
    })
    canvas(wrapper).vm.$emit('connect', {
      source: 'shapes',
      sourceHandle: 'out',
      target: 'summary',
      targetHandle: 'in',
    })
    stubElementAt(wrapper, 'tiles')
    canvas(wrapper).vm.$emit('connectEnd', {
      event: { clientX: 1, clientY: 1 },
      connectionState: { isValid: true },
    })
    await settle()
    expect(changes).toHaveLength(1)
    expect(changes[0]!.graph.dependencies('tiles')).not.toContain('shapes')
  })
})

describe('connecting and disconnecting from the step menu', () => {
  async function openMenu(wrapper: VueWrapper, id: string, item: string) {
    await select(wrapper, id)
    await button(wrapper, `Actions for step ${id}`).trigger('click')
    await settle()
    const entry = wrapper
      .find('[data-testid="node-menu"]')
      .findAll('[role="menuitem"]')
      .find((candidate) => candidate.text().includes(item))
    await entry!.trigger('click')
    await settle()
  }

  function dialog() {
    return openDialog()
  }

  it('opens the details of the step from its menu', async () => {
    const { wrapper, opens } = await open()
    await openMenu(wrapper, 'fetch', 'Open details')
    expect(opens).toEqual(['fetch'])
  })

  it('makes another step wait for this one, with the keyboard-friendly form', async () => {
    const { wrapper, changes } = await open({}, twoSteps)
    await openMenu(wrapper, 'fetch', 'Connect or disconnect')
    await dialog().find('select').setValue('write')
    await dialog().find('form').trigger('submit')
    await settle()
    expect(changes[0]!.graph.dependencies('write')).toContain('fetch')
    expect(changes[0]!.text).toContain(
      'records: ${steps.fetch.outputs.records}',
    )
  })

  it('makes this step wait for another', async () => {
    const { wrapper, changes } = await open({}, twoSteps)
    await openMenu(wrapper, 'write', 'Connect or disconnect')
    await dialog().find('input[value="before"]').setValue(true)
    await dialog().find('select').setValue('fetch')
    await dialog().find('form').trigger('submit')
    await settle()
    expect(changes[0]!.graph.dependencies('write')).toContain('fetch')
  })

  it('keeps the dialog open and says why a connection is refused', async () => {
    const { wrapper, changes } = await open()
    await openMenu(wrapper, 'geometry', 'Connect or disconnect')
    await dialog().find('select').setValue('fetch')
    await dialog().find('form').trigger('submit')
    await settle()
    expect(changes).toEqual([])
    expect(dialog().find('[data-testid="connect-error"]').text()).toBe(
      'Cycle: fetch -> geometry -> fetch.',
    )
  })

  it('lists what the step is connected to and disconnects it', async () => {
    const { wrapper, changes } = await open()
    await openMenu(wrapper, 'write', 'Connect or disconnect')
    expect(dialog().text()).toContain('write waits for write-schema')
    expect(dialog().text()).toContain('write waits for schema')
    await button(
      dialog() as never,
      'Disconnect write waits for write-schema',
    ).trigger('click')
    await settle()
    expect(changes[0]!.graph.dependencies('write')).not.toContain(
      'write-schema',
    )
    expect(message(wrapper).text()).toBe(
      'Disconnected write-schema from write.',
    )
  })
})

describe('connecting sockets by drag', () => {
  const sockets = loadFlow(`format: 1
name: sockets
target: distribution
steps:
  - id: fetch
    kind: builtin
    uses: fetch.crawl
  - id: write
    kind: builtin
    uses: write.enhancement
    after: [fetch]
    with:
      records: \${steps.fetch.outputs.records}
  - id: tiles
    kind: builtin
    uses: geo.ingest
    after: [fetch]
`)

  async function dragSockets(
    wrapper: VueWrapper,
    from: string,
    output: string,
    to: string,
    input: string,
  ) {
    canvas(wrapper).vm.$emit('connect', {
      source: from,
      sourceHandle: `out:${output}`,
      target: to,
      targetHandle: `in:${input}`,
    })
    await settle()
  }

  it('sets the input to the output it was dropped on', async () => {
    const { wrapper, changes } = await open({}, sockets)
    await dragSockets(wrapper, 'fetch', 'records', 'tiles', 'features')
    expect(changes).toHaveLength(1)
    expect(changes[0]!.text).toContain(
      'features: ${steps.fetch.outputs.records}',
    )
    expect(message(wrapper).text()).toBe(
      'Connected fetch to Map features of tiles.',
    )
    const edges = canvasProp(wrapper, 'edges') as { targetHandle: string }[]
    expect(edges.some((edge) => edge.targetHandle === 'in:features')).toBe(true)
  })

  it('refuses sockets of different types and says why', async () => {
    const { wrapper, changes } = await open({}, sockets)
    await dragSockets(wrapper, 'fetch', 'changed', 'tiles', 'features')
    expect(changes).toEqual([])
    expect(message(wrapper).text()).toContain('takes a file')
  })

  it('only offers a socket the type of the wire fits', async () => {
    const { wrapper } = await open({}, sockets)
    const valid = canvas(wrapper).props() as {
      isValidConnection: (connection: unknown) => boolean
    }
    const connection = (output: string, input: string) => ({
      source: 'fetch',
      sourceHandle: `out:${output}`,
      target: 'tiles',
      targetHandle: `in:${input}`,
    })
    expect(valid.isValidConnection(connection('records', 'features'))).toBe(
      true,
    )
    expect(valid.isValidConnection(connection('changed', 'features'))).toBe(
      false,
    )
    expect(
      valid.isValidConnection({
        source: 'fetch',
        sourceHandle: 'out',
        target: 'tiles',
        targetHandle: 'in:features',
      }),
    ).toBe(false)
  })

  it('draws the wire in the colour of its type and removes just that wire', async () => {
    const { wrapper, changes } = await open({}, sockets)
    const wire = (
      canvasProp(wrapper, 'edges') as {
        id: string
        style: Record<string, string>
        class: string
      }[]
    ).find((edge) => edge.id === 'dep:fetch>write#records')!
    expect(wire.class).toContain('flow-edge-wire')
    expect(wire.style['--wire']).toBe('rgb(var(--color-chart-8))')
    canvas(wrapper).vm.$emit('selectionChange', {
      nodes: [],
      edges: [{ id: wire.id }],
    })
    await settle()
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }),
    )
    await settle()
    expect(changes).toHaveLength(1)
    expect(changes[0]!.text).not.toContain('records: ${steps.fetch')
    expect(changes[0]!.graph.dependencies('write')).toEqual(['fetch'])
  })
})

describe('removing a connection', () => {
  async function selectEdge(wrapper: VueWrapper, id: string) {
    canvas(wrapper).vm.$emit('selectionChange', {
      nodes: [],
      edges: [{ id }],
    })
    await settle()
  }

  function press(key: string) {
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true }),
    )
  }

  const afterEdge = 'dep:write-schema>write'

  it('removes the selected connection with Delete', async () => {
    const { wrapper, changes } = await open()
    await selectEdge(wrapper, afterEdge)
    press('Delete')
    await settle()
    expect(changes).toHaveLength(1)
    expect(changes[0]!.graph.dependencies('write')).not.toContain(
      'write-schema',
    )
    expect(message(wrapper).text()).toBe(
      'Disconnected write-schema from write.',
    )
  })

  describe('with references on the connection', () => {
    async function ask() {
      const opened = await open({}, twoSteps)
      await drag(opened.wrapper, 'fetch', 'write')
      await selectEdge(opened.wrapper, 'dep:fetch>write')
      press('Backspace')
      await settle()
      return opened
    }

    it('asks before it clears them, and changes nothing yet', async () => {
      const { changes } = await ask()
      const dialog = openDialog()
      expect(dialog.text()).toContain(
        'Remove the connection from fetch to write',
      )
      expect(dialog.find('[data-testid="edge-references"]').text()).toContain(
        'input records',
      )
      expect(changes).toHaveLength(1)
    })

    it('clears the references and the wait together', async () => {
      const { changes } = await ask()
      await openDialog().find('[data-testid="edge-clear"]').trigger('click')
      await settle()
      expect(changes).toHaveLength(2)
      expect(changes[1]!.text).not.toContain('records: ${steps')
      expect(changes[1]!.text).not.toContain('after: [fetch]')
    })

    it('can drop only the wait and keep the references', async () => {
      const { changes } = await ask()
      await openDialog().find('[data-testid="edge-keep"]').trigger('click')
      await settle()
      expect(changes[1]!.text).toContain(
        'records: ${steps.fetch.outputs.records}',
      )
      expect(changes[1]!.text).not.toContain('after: [fetch]')
    })

    it('says why a dependency a condition holds stays', async () => {
      const { wrapper, changes } = await open()
      await selectEdge(wrapper, 'dep:geometry>tiles')
      press('Delete')
      await settle()
      await openDialog().find('[data-testid="edge-clear"]').trigger('click')
      await settle()
      expect(changes).toEqual([])
      expect(openDialog().find('[data-testid="edge-error"]').text()).toContain(
        'still depends on "geometry"',
      )
    })
  })

  it('does nothing without a selected connection, or from a read-only canvas', async () => {
    const { wrapper, changes } = await open()
    press('Delete')
    await settle()
    expect(changes).toEqual([])
    const readonly = await open({ readonly: true })
    await selectEdge(readonly.wrapper, afterEdge)
    press('Delete')
    await settle()
    expect(readonly.changes).toEqual([])
    void wrapper
  })

  it('leaves a key pressed in a text field alone', async () => {
    const { wrapper, changes } = await open()
    await selectEdge(wrapper, afterEdge)
    const field = document.createElement('input')
    document.body.append(field)
    field.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }),
    )
    field.remove()
    await settle()
    expect(changes).toEqual([])
  })

  it('draws edges that can be selected and focused, but not the trigger ones', async () => {
    const { wrapper } = await open({
      trigger: { lines: ['x'], empty: false },
    })
    const edges = canvasProp(wrapper, 'edges') as {
      source: string
      selectable: boolean
      focusable: boolean
      type: string
    }[]
    for (const edge of edges) {
      expect(edge.type).toBe('flow')
      expect(edge.selectable).toBe(edge.source !== '@trigger')
      expect(edge.focusable).toBe(edge.source !== '@trigger')
    }
  })
})

describe('deleting a step', () => {
  async function ask(wrapper: VueWrapper, id: string) {
    await select(wrapper, id)
    await button(wrapper, `Actions for step ${id}`).trigger('click')
    await settle()
    await wrapper
      .find('[data-testid="node-menu"]')
      .findAll('[role="menuitem"]')
      .find((item) => item.text() === 'Delete step')!
      .trigger('click')
    await settle()
  }

  it('warns about the references that stay before removing it', async () => {
    const { wrapper, changes } = await open()
    await ask(wrapper, 'tiles')
    const references = openDialog().find('[data-testid="delete-references"]')
    expect(references.text()).toContain('2 references to its outputs stay')
    expect(references.text()).toContain('steps[8].with.preview')
    expect(changes).toEqual([])
    await confirmDelete()
    expect(changes[0]!.graph.has('tiles')).toBe(false)
    expect(message(wrapper).text()).toBe('Deleted step tiles.')
  })

  it('takes the position of the step with it', async () => {
    const placed = setLayout(contentFlow(), {
      nodes: { tiles: { x: 1, y: 2 }, fetch: { x: 3, y: 4 } },
    })
    const { wrapper, changes } = await open({}, placed)
    await ask(wrapper, 'tiles')
    await confirmDelete()
    expect(layoutOf(changes[0]!).nodes).toEqual({ fetch: { x: 3, y: 4 } })
  })

  it('asks on the Delete key too, for the step that has the focus', async () => {
    const { wrapper, changes } = await open()
    await stepNode(wrapper, 'summary').trigger('keydown', { key: 'Delete' })
    await settle()
    expect(openDialog().text()).toContain('Delete step summary?')
    expect(changes).toEqual([])
  })

  it('opens the step menu with the context menu key, and closes it with Escape', async () => {
    const { wrapper } = await open()
    await stepNode(wrapper, 'summary').trigger('keydown', {
      key: 'ContextMenu',
    })
    await settle()
    expect(wrapper.find('[data-testid="node-menu"]').exists()).toBe(true)
    await wrapper
      .find('[data-testid="node-menu"]')
      .trigger('keydown', { key: 'Escape' })
    await settle()
    expect(wrapper.find('[data-testid="node-menu"]').exists()).toBe(false)
  })

  it('refuses to delete the last step', async () => {
    const single = loadFlow(`format: 1
name: one
target: distribution
steps:
  - id: only
    kind: builtin
    uses: probe.http
`)
    const { wrapper, changes } = await open({}, single)
    await ask(wrapper, 'only')
    await confirmDelete()
    expect(changes).toEqual([])
    expect(message(wrapper).text()).toContain('needs at least one step')
  })
})

describe('adding steps with the picker', () => {
  async function openPicker(wrapper: VueWrapper) {
    await button(wrapper, 'Add a step').trigger('click')
    await settle()
    return wrapper.find('[data-testid="nodes-panel"]')
  }

  function entry(wrapper: VueWrapper, title: string) {
    const found = wrapper
      .find('[data-testid="nodes-panel"]')
      .findAll('button[data-entry]')
      .find((item) => item.attributes('data-entry')?.endsWith(`:${title}`))
    if (!found) throw new Error(`no entry ${title}`)
    return found
  }

  it('lists registry types and scripts in groups and filters them', async () => {
    const { wrapper } = await open()
    const picker = await openPicker(wrapper)
    expect(picker.text()).toContain('Publish the map layer')
    expect(picker.text()).toContain('content.geometry')
    const groups = picker.findAll('h4').map((item) => item.text())
    expect(groups).toEqual([
      'Fetch',
      'Read and convert',
      'Script',
      'Map layers',
      'Write',
    ])
    await picker.find('input[type="search"]').setValue('tile server')
    expect(picker.text()).not.toContain('Check the source is reachable')
    expect(picker.text()).toContain('Publish the map layer')
    await picker.find('input[type="search"]').setValue('geo.ingest')
    expect(picker.findAll('button[data-entry]')).toHaveLength(1)
  })

  it('opens from the plus at the top right of the canvas', async () => {
    const { wrapper } = await open()
    await wrapper.find('[data-testid="open-picker"]').trigger('click')
    await settle()
    expect(wrapper.find('[data-testid="nodes-panel"]').exists()).toBe(true)
  })

  it('opens from the plus of a step and inserts the step after it, with its position', async () => {
    const { wrapper, changes, selects } = await open()
    await button(wrapper, 'Add a step after shapes').trigger('click')
    await settle()
    expect(wrapper.find('[data-testid="nodes-panel"]').text()).toContain(
      'after shapes',
    )
    await entry(wrapper, 'geo.ingest').trigger('click')
    await settle()
    expect(changes[0]!.graph.steps.indexOf('geo-ingest')).toBe(
      changes[0]!.graph.steps.indexOf('shapes') + 1,
    )
    expect(changes[0]!.graph.dependencies('geo-ingest')).toContain('shapes')
    const layout = layoutOf(changes[0]!)
    expect(layout.nodes['geo-ingest']).toBeDefined()
    expect(layout.nodes['geo-ingest']!.x).toBeGreaterThan(
      layout.nodes.shapes!.x,
    )
    expect(selects.at(-1)).toBe('geo-ingest')
    expect(message(wrapper).text()).toBe(
      'Added Publish the map layer as step geo-ingest.',
    )
    expect(wrapper.find('[data-testid="nodes-panel"]').exists()).toBe(false)
  })

  it('does not put the new step on top of another', async () => {
    const { wrapper, changes } = await open()
    await button(wrapper, 'Add a step after fetch').trigger('click')
    await settle()
    await entry(wrapper, 'probe.http').trigger('click')
    await settle()
    const layout = layoutOf(changes[0]!)
    const added = layout.nodes['probe-http']
    for (const [id, other] of Object.entries(layout.nodes)) {
      if (id === 'probe-http') continue
      const apart =
        Math.abs(other.x - added!.x) >= 300 ||
        Math.abs(other.y - added!.y) >= 150
      expect(apart, `${id} and the new step overlap`).toBe(true)
    }
  })

  it('wires an input to the output of the same name, else only waits', async () => {
    const { wrapper, changes } = await open({}, twoSteps)
    await button(wrapper, 'Add a step after fetch').trigger('click')
    await settle()
    await entry(wrapper, 'write.enhancement').trigger('click')
    await settle()
    expect(changes[0]!.text).toMatch(
      /id: write-enhancement[\s\S]*records: \$\{steps\.fetch\.outputs\.records\}/,
    )
    await button(wrapper, 'Add a step after fetch').trigger('click')
    await settle()
    await entry(wrapper, 'geo.ingest').trigger('click')
    await settle()
    expect(changes[1]!.text).toMatch(/id: geo-ingest[\s\S]*after: \[fetch\]/)
  })

  it('adds a finally step after a finally step without being asked', async () => {
    const { wrapper, changes } = await open()
    await button(wrapper, 'Add a step after write').trigger('click')
    await settle()
    await entry(wrapper, 'probe.http').trigger('click')
    await settle()
    expect(changes[0]!.graph.isFinally('probe-http')).toBe(true)
  })

  it('adds a script step by script name', async () => {
    const { wrapper, changes } = await open()
    await openPicker(wrapper)
    await entry(wrapper, 'content.geometry').trigger('click')
    await settle()
    expect(changes[0]!.text).toMatch(
      /id: content-geometry\s+kind: script\s+uses: content.geometry/,
    )
  })

  it('adds the first match with Enter in the search field, and closes with Escape', async () => {
    const { wrapper, changes } = await open()
    const picker = await openPicker(wrapper)
    await picker.find('input[type="search"]').setValue('probe.http')
    await picker
      .find('input[type="search"]')
      .trigger('keydown', { key: 'Enter' })
    await settle()
    expect(changes[0]!.graph.has('probe-http')).toBe(true)
    const again = await openPicker(wrapper)
    await again.trigger('keydown', { key: 'Escape' })
    await settle()
    expect(wrapper.find('[data-testid="nodes-panel"]').exists()).toBe(false)
  })

  it('numbers an id that is taken', async () => {
    const { wrapper, changes } = await open()
    await openPicker(wrapper)
    await entry(wrapper, 'fetch.crawl').trigger('click')
    await settle()
    await openPicker(wrapper)
    await entry(wrapper, 'fetch.crawl').trigger('click')
    await settle()
    expect(changes[1]!.graph.has('fetch-crawl-2')).toBe(true)
  })

  it('adds it as a finally step when asked', async () => {
    const { wrapper, changes } = await open()
    const picker = await openPicker(wrapper)
    await picker.find('[data-testid="palette-finally"] input').setValue(true)
    await entry(wrapper, 'probe.http').trigger('click')
    await settle()
    expect(changes[0]!.graph.isFinally('probe-http')).toBe(true)
  })

  it('places a picker entry dropped on the canvas where it was dropped', async () => {
    const { wrapper, changes } = await open()
    const surface = wrapper.find('.flow-canvas')
    const dropped = new Event('drop', { bubbles: true, cancelable: true })
    Object.assign(dropped, {
      clientX: 400,
      clientY: 300,
      dataTransfer: {
        types: [PICKER_DRAG_TYPE],
        getData: () =>
          JSON.stringify({ key: 'builtin:probe.http', finallyStep: false }),
      },
    })
    surface.element.dispatchEvent(dropped)
    await settle()
    expect(changes[0]!.graph.has('probe-http')).toBe(true)
    expect(changes[0]!.graph.dependencies('probe-http')).toEqual([])
    expect(layoutOf(changes[0]!).nodes['probe-http']).toBeDefined()
  })
})

describe('new script from the nodes panel', () => {
  async function ask(wrapper: VueWrapper) {
    await button(wrapper, 'Add a step after shapes').trigger('click')
    await settle()
    await wrapper.find('[data-testid="new-script"]').trigger('click')
    await settle()
    return openDialog()
  }

  it('asks a name that defaults to the flow and the step', async () => {
    const { wrapper } = await open()
    const dialog = await ask(wrapper)
    expect(dialog.find('input').element.value).toBe('content.script')
  })

  it('refuses a name that is not dotted kebab-case, or already a script', async () => {
    const { wrapper, changes } = await open()
    const dialog = await ask(wrapper)
    for (const name of [
      'Content.Geometry',
      'content_geometry',
      'content.geometry',
    ]) {
      await dialog.find('input').setValue(name)
      await dialog.find('form').trigger('submit')
      await settle()
      expect(dialog.text()).toMatch(/lower-case|already exists/)
    }
    expect(changes).toEqual([])
  })

  it('adds a script step after the step with a declared output and opens its details', async () => {
    const { wrapper, changes, opens } = await open()
    const dialog = await ask(wrapper)
    await dialog.find('input').setValue('content.tidy-up')
    await dialog.find('form').trigger('submit')
    await settle()
    expect(changes[0]!.text).toMatch(
      /id: tidy-up\s+kind: script\s+uses: content.tidy-up/,
    )
    expect(changes[0]!.text).toMatch(/outputs:\s+result:/)
    expect(changes[0]!.graph.dependencies('tidy-up')).toContain('shapes')
    expect(opens).toEqual(['tidy-up'])
  })
})

describe('opening the details of a step', () => {
  it('opens on a double click and on Enter', async () => {
    const { wrapper, opens } = await open({
      trigger: { lines: [], empty: true },
    })
    canvas(wrapper).vm.$emit('nodeDoubleClick', { node: { id: 'geometry' } })
    await settle()
    await stepNode(wrapper, 'fetch').trigger('keydown', { key: 'Enter' })
    await settle()
    canvas(wrapper).vm.$emit('nodeDoubleClick', { node: { id: '@trigger' } })
    await settle()
    expect(opens).toEqual(['geometry', 'fetch', '@trigger'])
  })

  it('also opens on a read-only canvas, where the details only read', async () => {
    const { wrapper, opens } = await open({ readonly: true })
    canvas(wrapper).vm.$emit('nodeDoubleClick', { node: { id: 'geometry' } })
    await settle()
    expect(opens).toEqual(['geometry'])
  })

  it('does not open on a single click', async () => {
    const { wrapper, opens } = await open()
    canvas(wrapper).vm.$emit('nodeClick', { node: { id: 'geometry' } })
    await settle()
    expect(opens).toEqual([])
  })
})

describe('the canvas toolbar', () => {
  it('zooms, fits and tidies up from the bottom left', async () => {
    const { wrapper } = await open()
    const tools = wrapper.find('[data-testid="canvas-tools"]')
    for (const id of ['zoom-in', 'zoom-out', 'fit-view', 'auto-arrange'])
      expect(tools.find(`[data-testid="${id}"]`).exists(), id).toBe(true)
  })

  it('leaves out tidy up on a read-only canvas', async () => {
    const { wrapper } = await open({ readonly: true })
    const tools = wrapper.find('[data-testid="canvas-tools"]')
    expect(tools.find('[data-testid="zoom-in"]').exists()).toBe(true)
    expect(tools.find('[data-testid="auto-arrange"]').exists()).toBe(false)
  })
})

describe('run overlay', () => {
  const statuses = [
    { stepId: 'fetch', status: 'succeeded', attempts: 1 },
    { stepId: 'geometry', status: 'failed', attempts: 3 },
    { stepId: 'tiles', status: 'skipped', attempts: 0 },
    { stepId: 'shapes', status: 'running', attempts: 1 },
  ]

  it('colours each node by status and labels it in words', async () => {
    const { wrapper } = await open({ readonly: true, statuses })
    for (const [id, status, word] of [
      ['fetch', 'succeeded', 'Succeeded'],
      ['geometry', 'failed', 'Failed'],
      ['tiles', 'skipped', 'Skipped'],
      ['shapes', 'running', 'Running'],
    ]) {
      const node = stepNode(wrapper, id!).find('.flow-node')
      expect(node.classes(), id).toContain(`status-${status}`)
      expect(node.attributes('data-status')).toBe(status)
      expect(node.text()).toContain(word)
    }
    expect(
      stepNode(wrapper, 'write').find('.flow-node').attributes('data-status'),
    ).toBeUndefined()
    expect(stepNode(wrapper, 'geometry').attributes('aria-label')).toContain(
      'status Failed',
    )
  })

  it('draws the edges of a skipped step dashed', async () => {
    const { wrapper } = await open({ readonly: true, statuses })
    const edges = canvasProp(wrapper, 'edges') as {
      source: string
      target: string
      class: string
    }[]
    const intoTiles = edges.filter((edge) => edge.target === 'tiles')
    expect(intoTiles.length).toBeGreaterThan(0)
    expect(intoTiles.every((edge) => edge.class.includes('is-dashed'))).toBe(
      true,
    )
    expect(
      edges.find((edge) => edge.source === 'fetch' && edge.target === 'shapes')
        ?.class,
    ).not.toContain('is-dashed')
  })

  it('cannot edit: no toolbar, no menu, no add button, no delete', async () => {
    const { wrapper, changes } = await open({ readonly: true, statuses })
    expect(wrapper.find('[data-testid="open-picker"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="auto-arrange"]').exists()).toBe(false)
    expect(wrapper.find('.node-menu-button').exists()).toBe(false)
    expect(wrapper.find('.add-after-button').exists()).toBe(false)
    await drag(wrapper, 'fetch', 'summary')
    await stepNode(wrapper, 'summary').trigger('keydown', { key: 'Delete' })
    await settle()
    expect(changes).toEqual([])
    expect(openDialog().exists()).toBe(false)
    const nodes = canvasProp(wrapper, 'nodes') as { draggable: boolean }[]
    expect(nodes.every((node) => !node.draggable)).toBe(true)
  })

  it('reports the selected step and follows the one it is given', async () => {
    const { wrapper, selects } = await open({
      readonly: true,
      statuses,
      selected: 'geometry',
    })
    expect(stepNode(wrapper, 'geometry').find('.is-selected').exists()).toBe(
      true,
    )
    await select(wrapper, 'write')
    expect(selects).toEqual(['write'])
    await wrapper.setProps({})
  })
})
