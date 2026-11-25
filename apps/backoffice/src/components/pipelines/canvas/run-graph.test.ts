import { afterEach, describe, expect, it } from 'vitest'
import { VueFlow } from '@xyflow/vue'
import type { VueWrapper } from '@vue/test-utils'
import { mockRunIds } from '../../../../test/mocks/engine.ts'
import { mountApp, settle } from '../../../../test/support.ts'

let cleanup: (() => void) | undefined

afterEach(() => {
  cleanup?.()
  cleanup = undefined
})

async function open(runId: string) {
  const mounted = await mountApp(`/catalog/pipelines/runs/${runId}`)
  cleanup = mounted.cleanup
  await settle(12)
  return mounted.wrapper
}

function switcher(wrapper: VueWrapper, label: 'Graph' | 'List') {
  const found = wrapper.findAll('button').find((item) => item.text() === label)
  if (!found) throw new Error(`no ${label} button`)
  return found
}

describe('run detail graph', () => {
  it('opens on the graph with each step coloured by its status', async () => {
    const wrapper = await open(mockRunIds.failedWrite)
    const nodes = wrapper.findAll('.vue-flow__node')
    expect(nodes.map((node) => node.attributes('data-id'))).toEqual([
      'fetch',
      'geometry',
      'tiles',
      'write',
    ])
    const status = (id: string) =>
      wrapper
        .find(`.vue-flow__node[data-id="${id}"] .flow-node`)
        .attributes('data-status')
    expect(status('fetch')).toBe('succeeded')
    expect(status('geometry')).toBe('succeeded')
    expect(status('write')).toBe('failed')
    expect(
      wrapper.find('[data-testid="flow-canvas"]').attributes('aria-label'),
    ).toBe('Steps of content revision 7, coloured by status')
    expect(wrapper.find('li[data-step]').exists()).toBe(false)
  })

  it('has no editing controls in the run view', async () => {
    const wrapper = await open(mockRunIds.failedWrite)
    expect(wrapper.find('[data-testid="canvas-selection"]').exists()).toBe(
      false,
    )
    expect(wrapper.find('input[type="search"]').exists()).toBe(false)
  })

  it('shows the details of the step picked in the graph', async () => {
    const wrapper = await open(mockRunIds.failedWrite)
    expect(wrapper.find('#steps-heading').exists()).toBe(false)
    wrapper.findComponent(VueFlow).vm.$emit('selectionChange', {
      nodes: [{ id: 'fetch' }],
      edges: [],
    })
    await settle()
    expect(wrapper.text()).toContain('Step fetch')
    expect(
      wrapper.find('.vue-flow__node[data-id="fetch"] .is-selected').exists(),
    ).toBe(true)
  })

  it('keeps the indented outline as a list alternative', async () => {
    const wrapper = await open(mockRunIds.failedWrite)
    expect(switcher(wrapper, 'Graph').attributes('aria-pressed')).toBe('true')
    await switcher(wrapper, 'List').trigger('click')
    await settle()
    expect(
      wrapper
        .findAll('li[data-step]')
        .map((item) => item.attributes('data-step')),
    ).toEqual(['fetch', 'geometry', 'write'])
    expect(wrapper.find('.vue-flow').exists()).toBe(false)
    await switcher(wrapper, 'Graph').trigger('click')
    await settle()
    expect(wrapper.find('.vue-flow').exists()).toBe(true)
  })
})
