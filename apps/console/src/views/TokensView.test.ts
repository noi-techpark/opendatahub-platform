import { IamError, type ApiToken } from '@opendatahub/api'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { appPlugins, fakeIam, token } from '../../test/support.ts'
import TokensView from './TokensView.vue'

afterEach(() => {
  localStorage.clear()
  document.body.innerHTML = ''
})

async function view(listed: ApiToken[], iam = fakeIam()) {
  vi.mocked(iam.listTokens).mockResolvedValue(listed)
  const wrapper = mount(TokensView, {
    attachTo: document.body,
    global: { plugins: appPlugins({ signedIn: true, iam }) },
  })
  await flushPromises()
  return { wrapper, iam }
}

describe('TokensView', () => {
  it('lists what each token carries now, by API', async () => {
    const { wrapper } = await view([token()])
    const row = wrapper.get('tbody tr')
    expect(row.text()).toContain('ci')
    expect(row.text()).toContain('Catalog')
    expect(row.text()).toContain('catalog-editor')
    expect(row.text()).toContain('catalog-basic')
    expect(row.text()).toContain('Never')
  })

  it('says when a token follows every role of its owner', async () => {
    const { wrapper } = await view([
      token({ grants: { 'opendatahub-catalog': ['*'] } }),
    ])
    expect(wrapper.get('tbody').text()).toContain('follows all your roles')
  })

  it('says when a token identifies the person and nothing else', async () => {
    const { wrapper } = await view([token({ grants: {}, effective: {} })])
    expect(wrapper.get('tbody').text()).toContain(
      'No roles, it identifies you only',
    )
  })

  it('marks a token that expired and one that is about to', async () => {
    const soon = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()
    const { wrapper } = await view([
      token({
        id: 'a',
        name: 'old',
        expired: true,
        expiresAt: '2026-01-01T00:00:00Z',
      }),
      token({ id: 'b', name: 'ending', expiresAt: soon }),
    ])
    const rows = wrapper.findAll('tbody tr')
    expect(rows[0]!.text()).toContain('Expired')
    expect(rows[1]!.text()).toContain('Expires soon')
  })

  it('says there are no tokens', async () => {
    const { wrapper } = await view([])
    expect(wrapper.text()).toContain('You have no tokens yet.')
  })

  it('links to the new token form', async () => {
    const { wrapper } = await view([])
    expect(wrapper.get('a[href="/tokens/new"]').text()).toBe('New token')
  })

  it('asks before it revokes, then revokes and reads the list again', async () => {
    const iam = fakeIam()
    const { wrapper } = await view([token()], iam)
    vi.mocked(iam.listTokens).mockResolvedValue([])

    await wrapper.get('button[aria-label="Revoke ci"]').trigger('click')
    await flushPromises()
    const dialog = document.body.querySelector('[role="dialog"]')!
    expect(dialog.textContent).toContain('Revoke this token?')
    expect(dialog.textContent).toContain('“ci”')
    expect(iam.revokeToken).not.toHaveBeenCalled()

    const confirm = [...dialog.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Revoke token',
    )!
    confirm.click()
    await flushPromises()
    expect(iam.revokeToken).toHaveBeenCalledExactlyOnceWith('t1')
    expect(wrapper.text()).toContain('You have no tokens yet.')
  })

  it('keeps the token and says so when IAM refuses the revoke', async () => {
    const iam = fakeIam({
      revokeToken: vi.fn(async () => {
        throw new IamError(503, 'unavailable', 'down')
      }),
    })
    const { wrapper } = await view([token()], iam)
    await wrapper.get('button[aria-label="Revoke ci"]').trigger('click')
    await flushPromises()
    const dialog = document.body.querySelector('[role="dialog"]')!
    ;[...dialog.querySelectorAll('button')]
      .find((button) => button.textContent?.trim() === 'Revoke token')!
      .click()
    await flushPromises()
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain(
      'The service is not available right now.',
    )
    expect(wrapper.get('tbody').text()).toContain('ci')
  })

  it('offers a retry when the tokens cannot be read', async () => {
    const iam = fakeIam({
      listTokens: vi
        .fn()
        .mockRejectedValueOnce(new Error('down'))
        .mockResolvedValue([token()]),
    })
    const wrapper = mount(TokensView, {
      attachTo: document.body,
      global: { plugins: appPlugins({ signedIn: true, iam }) },
    })
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain(
      'Your tokens could not be loaded.',
    )
    await wrapper.get('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(wrapper.get('tbody').text()).toContain('ci')
  })
})
