import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import { TRIGGER_ID } from '../../components/pipelines/canvas/model.ts'
import { flowEditUrl, nodeSelection, selectedNode } from './flow-edit.url.ts'

describe('the URL of the flow editor', () => {
  it('reads and writes the same link and keeps what is not its own', () => {
    const link =
      'utm_source=mail&view=executions&sel=step:fetch&panel=node&run=0193a4c2&execution=0193a4c3'
    const state = flowEditUrl.read(link)
    expect(state.view).toBe('executions')
    expect(selectedNode(state)).toBe('fetch')
    expect(state.panel).toBe('node')
    expect(state.run).toBe('0193a4c2')
    expect(state.execution).toBe('0193a4c3')
    expect(serialize(flowEditUrl.write(state, link))).toBe(link)
  })

  it('opens on the editor with nothing selected and no query', () => {
    const state = flowEditUrl.read('')
    expect(state.view).toBe('editor')
    expect(selectedNode(state)).toBe('')
    expect(state.panel).toBeUndefined()
    expect(serialize(flowEditUrl.write(flowEditUrl.defaults()))).toBe('')
  })

  it('names the trigger and a step apart', () => {
    expect(nodeSelection(TRIGGER_ID)).toEqual({
      layer: 'trigger',
      id: 'trigger',
    })
    expect(selectedNode(flowEditUrl.read('?sel=trigger:trigger'))).toBe(
      TRIGGER_ID,
    )
    expect(nodeSelection('')).toBeUndefined()
    expect(nodeSelection('fetch')).toEqual({ layer: 'step', id: 'fetch' })
  })

  it('has no panel for the forms that ask', () => {
    expect(flowEditUrl.read('?panel=settings').panel).toBeUndefined()
    expect(flowEditUrl.read('?panel=test').panel).toBeUndefined()
    expect(flowEditUrl.read('?view=nonsense').view).toBe('editor')
  })
})
