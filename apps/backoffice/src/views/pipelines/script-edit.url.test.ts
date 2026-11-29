import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import { scriptEditUrl } from './script-edit.url.ts'

describe('the URL of the script editor', () => {
  it('reads and writes the same link and keeps what is not its own', () => {
    const link = 'utm_source=mail&view=revisions'
    const state = scriptEditUrl.read(link)
    expect(state.view).toBe('revisions')
    expect(serialize(scriptEditUrl.write(state, link))).toBe(link)
  })

  it('opens on the source with no query and drops an unknown tab', () => {
    expect(scriptEditUrl.read('?view=history').view).toBe('source')
    expect(serialize(scriptEditUrl.write(scriptEditUrl.defaults()))).toBe('')
  })
})
