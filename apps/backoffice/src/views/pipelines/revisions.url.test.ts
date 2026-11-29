import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import {
  revisionSelection,
  revisionsUrl,
  selectedRevision,
} from './revisions.url.ts'

describe('the URL of a flow or script page', () => {
  it('reads and writes the same link and keeps what is not its own', () => {
    const link = 'utm_source=mail&sel=revision:3&panel=source&against=1'
    const state = revisionsUrl.read(link)
    expect(selectedRevision(state)).toBe(3)
    expect(state.panel).toBe('source')
    expect(state.against).toBe(1)
    expect(serialize(revisionsUrl.write(state, link))).toBe(link)
  })

  it('writes a selection as revision:<number> and omits the diff panel', () => {
    expect(
      serialize(
        revisionsUrl.write({
          sel: revisionSelection(2),
          panel: 'diff',
        }),
      ),
    ).toBe('sel=revision:2')
  })

  it('selects nothing for a selection that is not a revision', () => {
    expect(selectedRevision(revisionsUrl.read('?sel=step:fetch'))).toBe(
      undefined,
    )
    expect(selectedRevision(revisionsUrl.read('?sel=revision:abc'))).toBe(
      undefined,
    )
    expect(selectedRevision(revisionsUrl.read('?sel=revision:0'))).toBe(
      undefined,
    )
    expect(revisionsUrl.read('?against=0&panel=x')).toEqual(
      revisionsUrl.defaults(),
    )
  })
})
