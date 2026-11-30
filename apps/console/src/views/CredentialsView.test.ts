import { IamError, type ApiToken } from '@opendatahub/api'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { appPlugins, fakeIam, token } from '../../test/support.ts'
import CredentialsView from './CredentialsView.vue'

afterEach(() => {
  localStorage.clear()
  document.body.innerHTML = ''
})

async function view(listed: ApiToken[], iam = fakeIam()) {
  vi.mocked(iam.listTokens).mockResolvedValue(listed)
  const wrapper = mount(CredentialsView, {
    attachTo: document.body,
    global: {
      plugins: appPlugins({ signedIn: true, iam }),
    },
  })
  await flushPromises()
  return { wrapper, iam }
}

async function openRowMenu(wrapper: VueWrapper, name: string) {
  await wrapper
    .get(`button[aria-label="Actions for ${name}"]`)
    .trigger('keydown', { key: 'Enter' })
  await flushPromises()
  return [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
}

describe('CredentialsView', () => {
  it('has no card of the roles the person holds: the tokens are the page', async () => {
    const { wrapper } = await view([])
    expect(wrapper.find('#access-level').exists()).toBe(false)
    expect(wrapper.findAll('h2').map((heading) => heading.text())).toEqual([
      'Tokens',
    ])
  })

  it('has no request for more access, which does not exist yet', async () => {
    const { wrapper } = await view([])
    expect(wrapper.text()).not.toMatch(/request more access|later/i)
  })

  it('links to the new token form', async () => {
    const { wrapper } = await view([])
    expect(wrapper.get('a[href="/credentials/new"]').text()).toBe(
      '+ Create token',
    )
  })

  it('lists what each token carries now, by API', async () => {
    const { wrapper } = await view([token()])
    const row = wrapper.get('tbody tr')
    expect(row.text()).toContain('ci')
    expect(row.text()).toContain('Catalog')
    expect(row.text()).toContain('catalog-editor, catalog-basic')
    expect(row.text()).toContain('Never')
    expect(row.text()).toContain('Not stored')
  })

  it('draws dates as dd.mm.yyyy and the last use relative to now', async () => {
    const used = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()
    const { wrapper } = await view([
      token({
        createdAt: '2026-10-12T10:00:00',
        expiresAt: '2030-03-04T10:00:00',
        lastUsedAt: used,
      }),
    ])
    const text = wrapper.get('tbody tr').text()
    expect(text).toContain('12.10.2026')
    expect(text).toContain('04.03.2030')
    expect(text).toContain('2 hours ago')
  })

  it('says when a token follows every role of its owner', async () => {
    const { wrapper } = await view([
      token({ grants: { 'opendatahub-catalog': ['*'] } }),
    ])
    expect(wrapper.get('tbody').text()).toContain('all your roles')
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
        expiresAt: '2026-01-01T00:00:00',
      }),
      token({ id: 'b', name: 'ending', expiresAt: soon }),
    ])
    const rows = wrapper.findAll('tbody tr')
    expect(rows[0]!.text()).toContain('Expired 01.01.2026')
    expect(rows[1]!.text()).toContain('Expires soon')
  })

  it('says once in bold that a value is shown once', async () => {
    const { wrapper } = await view([])
    expect(wrapper.get('p strong').text()).toBe('once')
  })

  it('says there are no tokens', async () => {
    const { wrapper } = await view([])
    expect(wrapper.text()).toContain('You have no tokens yet.')
  })

  it('asks before it revokes, then revokes and reads the list again', async () => {
    const iam = fakeIam()
    const { wrapper } = await view([token()], iam)
    vi.mocked(iam.listTokens).mockResolvedValue([])

    const items = await openRowMenu(wrapper, 'ci')
    expect(items.map((item) => item.textContent?.trim())).toEqual(['Revoke'])
    items[0]!.click()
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

  it('drops the revoked token at once, even when the refresh of the list fails', async () => {
    const iam = fakeIam()
    const { wrapper } = await view([token()], iam)
    vi.mocked(iam.listTokens).mockRejectedValue(new Error('down'))
    ;(await openRowMenu(wrapper, 'ci'))[0]!.click()
    await flushPromises()
    ;[...document.body.querySelectorAll<HTMLElement>('[role="dialog"] button')]
      .find((button) => button.textContent?.trim() === 'Revoke token')!
      .click()
    await flushPromises()
    expect(iam.revokeToken).toHaveBeenCalledOnce()
    expect(wrapper.text()).toContain('You have no tokens yet.')
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })

  it('keeps the token and says so when IAM refuses the revoke', async () => {
    const iam = fakeIam({
      revokeToken: vi.fn(async () => {
        throw new IamError(503, 'unavailable', 'down')
      }),
    })
    const { wrapper } = await view([token()], iam)
    ;(await openRowMenu(wrapper, 'ci'))[0]!.click()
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
    const wrapper = mount(CredentialsView, {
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

  it.each([
    [
      new IamError(401, 'unauthorized', 'token expired'),
      'Your sign-in has ended and could not be renewed.',
      'Details: HTTP 401 unauthorized: token expired',
    ],
    [
      new TypeError('Failed to fetch'),
      'The connection to the account service failed.',
      'Details: Failed to fetch',
    ],
    [
      new IamError(502, 'error', 'IAM answered 502.'),
      'The account service is not available right now.',
      'Details: HTTP 502 error: IAM answered 502.',
    ],
    [
      new SyntaxError('Unexpected token <'),
      'The account service sent an answer that could not be read.',
      'Details: Unexpected token <',
    ],
  ])(
    'says why the tokens cannot be read: %s',
    async (error, reason, detail) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const iam = fakeIam({ listTokens: vi.fn().mockRejectedValue(error) })
      const wrapper = mount(CredentialsView, {
        attachTo: document.body,
        global: { plugins: appPlugins({ signedIn: true, iam }) },
      })
      await flushPromises()
      const alert = wrapper.get('[role="alert"]').text()
      expect(alert).toContain('Your tokens could not be loaded.')
      expect(alert).toContain(reason)
      expect(alert).toContain(detail)
    },
  )
})
