import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { appPlugins, fakeIam, token } from '../../../test/support.ts'
import TokensWidget from './TokensWidget.vue'

describe('TokensWidget', () => {
  it('lists the first four tokens and leads to all of them', async () => {
    const iam = fakeIam()
    vi.mocked(iam.listTokens).mockResolvedValue(
      ['a', 'b', 'c', 'd', 'e'].map((name) => token({ id: name, name })),
    )
    const widget = mount(TokensWidget, {
      global: { plugins: appPlugins({ signedIn: true, iam }) },
    })
    await flushPromises()
    expect(widget.findAll('li').map((row) => row.text())).toEqual([
      expect.stringContaining('a'),
      expect.stringContaining('b'),
      expect.stringContaining('c'),
      expect.stringContaining('d'),
    ])
    expect(widget.get('a[href="/credentials"]').text()).toContain(
      'View all tokens',
    )
  })
})
