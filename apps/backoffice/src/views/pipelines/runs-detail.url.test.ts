import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import { runDetailUrl } from './runs-detail.url.ts'

describe('the URL of a run', () => {
  it('reads and writes the same link and keeps what is not its own', () => {
    const link = 'utm_source=mail&view=list&sel=step:geometry&panel=io&item=2'
    const state = runDetailUrl.read(link)
    expect(state).toEqual({
      view: 'list',
      sel: { layer: 'step', id: 'geometry' },
      panel: 'io',
      item: 2,
    })
    expect(serialize(runDetailUrl.write(state, link))).toBe(link)
  })

  it('opens on the graph and the logs with no query', () => {
    expect(runDetailUrl.read('')).toEqual({
      view: 'graph',
      sel: undefined,
      panel: 'logs',
      item: undefined,
    })
    expect(serialize(runDetailUrl.write(runDetailUrl.defaults()))).toBe('')
  })

  it('drops what is invalid', () => {
    expect(
      runDetailUrl.read('?view=table&sel=geometry&panel=output&item=-1'),
    ).toEqual(runDetailUrl.defaults())
  })

  it('writes the default values out when they go back to the default', () => {
    const link = 'view=list&panel=compare'
    expect(
      serialize(runDetailUrl.write({ view: 'graph', panel: 'logs' }, link)),
    ).toBe('')
  })
})
