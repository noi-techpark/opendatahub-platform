import { IamError, type ApiAccess } from '@opendatahub/api'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import {
  appPlugins,
  catalogAccess,
  fakeIam,
  token,
} from '../../test/support.ts'
import CreateTokenView from './CreateTokenView.vue'

afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  document.body.innerHTML = ''
})

const contentAccess: ApiAccess = {
  clientId: 'odh-api-core',
  label: 'Content API',
  roles: [
    { name: 'tourism-reader', inherited: false },
    { name: 'tourism-editor', inherited: false },
  ],
}

async function view(iam = fakeIam(), access: ApiAccess[] = [catalogAccess]) {
  const Empty = defineComponent({ template: '<p />' })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/credentials', component: Empty },
      { path: '/credentials/new', component: CreateTokenView },
    ],
  })
  await router.push('/credentials/new')
  const wrapper = mount(CreateTokenView, {
    attachTo: document.body,
    global: {
      plugins: [...appPlugins({ signedIn: true, access, iam }), router],
    },
  })
  await flushPromises()
  return { wrapper, iam, router }
}

const fillName = (
  wrapper: Awaited<ReturnType<typeof view>>['wrapper'],
  name: string,
) => wrapper.get('input[maxlength="64"]').setValue(name)
const submit = (wrapper: Awaited<ReturnType<typeof view>>['wrapper']) =>
  wrapper.get('form').trigger('submit')
const group = (
  wrapper: Awaited<ReturnType<typeof view>>['wrapper'],
  api: string,
) =>
  wrapper
    .findAll('fieldset')
    .find((fieldset) => fieldset.get('legend').text() === `Access to ${api}`)!

const trigger = (
  wrapper: Awaited<ReturnType<typeof view>>['wrapper'],
  api: string,
) =>
  wrapper
    .findAll('button[aria-expanded]')
    .find((button) => button.text().startsWith(api))!

const choose = (fieldset: ReturnType<typeof group>, value: string) =>
  fieldset.get(`button[role="radio"][value="${value}"]`).trigger('click')

describe('CreateTokenView', () => {
  it('has no token type and no presets, which do not exist yet', async () => {
    const { wrapper } = await view()
    expect(wrapper.text()).not.toMatch(
      /token type|presets|read-only|full access|later/i,
    )
    expect(wrapper.find('button[role="radio"][disabled]').exists()).toBe(false)
  })

  it('has the permissions as the section of the page, the summary under it', async () => {
    const { wrapper } = await view()
    const panel = wrapper.get('.overflow-hidden')
    const text = panel.text()
    expect(text.indexOf('Permissions')).toBeLessThan(
      text.indexOf('This token will be able to:'),
    )
    expect(text.indexOf('This token will be able to:')).toBeLessThan(
      text.indexOf('Expiration'),
    )
  })

  it('lists what the token will be able to do from the roles chosen', async () => {
    const { wrapper } = await view()
    await choose(group(wrapper, 'Catalog'), 'some')
    await group(wrapper, 'Catalog').get('button[aria-pressed]').trigger('click')
    expect(wrapper.get('.bg-surface-sunken').text()).toContain(
      'Catalog: catalog-editor',
    )
  })

  it('always lists the inherited roles, whatever the mode, since every token carries them', async () => {
    const { wrapper } = await view()
    const line = 'Catalog: catalog-basic (always included)'
    expect(wrapper.get('.bg-surface-sunken').text()).toContain(line)
    expect(wrapper.get('.bg-surface-sunken').text()).not.toContain(
      'Nothing yet',
    )
    await choose(group(wrapper, 'Catalog'), 'all')
    expect(wrapper.get('.bg-surface-sunken').text()).toContain(line)
    await choose(group(wrapper, 'Catalog'), 'none')
    expect(wrapper.get('.bg-surface-sunken').text()).toContain(line)
  })

  it('says an API with inherited roles and no choice gives only those', async () => {
    const { wrapper } = await view()
    expect(group(wrapper, 'Catalog').text()).toContain(
      'Only the always-included roles.',
    )
  })

  it('computes the expiration dates of the options', async () => {
    const { wrapper } = await view()
    const options = wrapper.findAll('option').map((option) => option.text())
    expect(options[0]).toMatch(/^30 days · \d\d\.\d\d\.\d{4}$/)
    expect(options[2]).toMatch(/^1 year · \d\d\.\d\d\.\d{4}$/)
    expect(options[3]).toBe('No expiry')
  })

  it('offers only the APIs the person can give a role of', async () => {
    const { wrapper } = await view()
    const apis = wrapper
      .findAll('button[aria-expanded]')
      .map((button) => button.text())
    expect(apis).toEqual(['Catalog No access'])
    expect(wrapper.text()).not.toContain('Content API')
    expect(group(wrapper, 'Catalog').text()).toContain(
      'Always included: catalog-basic',
    )
  })

  it('opens a lone API and keeps several closed', async () => {
    const one = await view()
    expect(trigger(one.wrapper, 'Catalog').attributes('aria-expanded')).toBe(
      'true',
    )
    one.wrapper.unmount()

    const { wrapper } = await view(fakeIam(), [catalogAccess, contentAccess])
    for (const api of ['Catalog', 'Content API']) {
      expect(trigger(wrapper, api).attributes('aria-expanded')).toBe('false')
    }
    await trigger(wrapper, 'Content API').trigger('click')
    expect(trigger(wrapper, 'Content API').attributes('aria-expanded')).toBe(
      'true',
    )
  })

  it('sums up the choice of each API in its header', async () => {
    const { wrapper } = await view(fakeIam(), [catalogAccess, contentAccess])
    const header = () => trigger(wrapper, 'Content API').text()
    expect(header()).toBe('Content API No access')
    await choose(group(wrapper, 'Content API'), 'all')
    expect(header()).toBe('Content API All my roles')
    await choose(group(wrapper, 'Content API'), 'some')
    expect(header()).toBe('Content API No role selected')
    const roles = group(wrapper, 'Content API').findAll('button[aria-pressed]')
    await roles[0]!.trigger('click')
    expect(header()).toBe('Content API 1 role')
    await roles[1]!.trigger('click')
    expect(header()).toBe('Content API 2 roles')
  })

  it('says so when the person has no role a token can be given', async () => {
    const { wrapper } = await view(fakeIam(), [])
    expect(wrapper.find('button[aria-expanded]').exists()).toBe(false)
    expect(wrapper.text()).toContain(
      'None of your roles can be given to a token.',
    )
    expect(wrapper.get('.bg-surface-sunken').text()).toContain(
      'the token identifies you only',
    )
  })

  it('opens the API whose choice it refuses', async () => {
    const { wrapper } = await view(fakeIam(), [catalogAccess, contentAccess])
    await fillName(wrapper, 'ci')
    await choose(group(wrapper, 'Content API'), 'some')
    await submit(wrapper)
    expect(trigger(wrapper, 'Content API').attributes('aria-expanded')).toBe(
      'true',
    )
    expect(trigger(wrapper, 'Catalog').attributes('aria-expanded')).toBe(
      'false',
    )
    expect(
      group(wrapper, 'Content API').get('[role="alert"]').text(),
    ).toContain('Select at least one role')
  })

  it('sends the grants of every API, whether its section is open or not', async () => {
    const { wrapper, iam } = await view(fakeIam(), [
      catalogAccess,
      contentAccess,
    ])
    await fillName(wrapper, 'ci')
    await choose(group(wrapper, 'Catalog'), 'all')
    await choose(group(wrapper, 'Content API'), 'some')
    await group(wrapper, 'Content API')
      .findAll('button[aria-pressed]')[1]!
      .trigger('click')
    await trigger(wrapper, 'Content API').trigger('click')
    await submit(wrapper)
    expect(iam.createToken).toHaveBeenCalledExactlyOnceWith({
      name: 'ci',
      grants: {
        'opendatahub-catalog': ['*'],
        'odh-api-core': ['tourism-editor'],
      },
      expiresInDays: 90,
    })
  })

  it('asks for a name before it asks IAM', async () => {
    const { wrapper, iam } = await view()
    await submit(wrapper)
    expect(wrapper.get('[role="alert"]').text()).toContain(
      'Give the token a name.',
    )
    expect(iam.createToken).not.toHaveBeenCalled()
  })

  it('asks for a role when the person chose to pick them', async () => {
    const { wrapper, iam } = await view()
    await fillName(wrapper, 'ci')
    await choose(group(wrapper, 'Catalog'), 'some')
    await submit(wrapper)
    expect(group(wrapper, 'Catalog').get('[role="alert"]').text()).toContain(
      'Select at least one role',
    )
    expect(iam.createToken).not.toHaveBeenCalled()
  })

  it('sends the name, the grants and the expiry', async () => {
    const { wrapper, iam } = await view()
    await fillName(wrapper, '  ci  ')
    const catalog = group(wrapper, 'Catalog')
    await await choose(catalog, 'some')
    await catalog.get('button[aria-pressed]').trigger('click')
    await wrapper.get('select').setValue('30')
    await submit(wrapper)
    expect(iam.createToken).toHaveBeenCalledExactlyOnceWith({
      name: 'ci',
      grants: { 'opendatahub-catalog': ['catalog-editor'] },
      expiresInDays: 30,
    })
  })

  it('leaves the expiry out for a token that does not expire', async () => {
    const { wrapper, iam } = await view()
    await fillName(wrapper, 'ci')
    await choose(group(wrapper, 'Catalog'), 'all')
    await wrapper.get('select').setValue('never')
    await submit(wrapper)
    expect(iam.createToken).toHaveBeenCalledExactlyOnceWith({
      name: 'ci',
      grants: { 'opendatahub-catalog': ['*'] },
    })
  })

  it('shows the value once, and goes back to the list when it is closed', async () => {
    const { wrapper, router } = await view()
    await fillName(wrapper, 'ci')
    await submit(wrapper)
    await flushPromises()

    const dialog = document.body.querySelector('[role="dialog"]')!
    expect(dialog.querySelector('output')?.textContent).toBe('odh_pat_s3cret')
    expect(dialog.textContent).toContain('Copy it now.')
    expect(
      JSON.stringify({ ...localStorage, ...sessionStorage }),
    ).not.toContain('odh_pat_s3cret')

    ;[...dialog.querySelectorAll('button')]
      .find((button) => button.textContent?.trim() === 'I have saved it')!
      .click()
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/credentials')
    expect(document.body.textContent).not.toContain('odh_pat_s3cret')
  })

  it('says in the dialog what the token will carry', async () => {
    const iam = fakeIam({
      createToken: vi.fn(async () => ({
        token: token({ name: 'ci' }),
        secret: 'odh_pat_x',
      })),
    })
    const { wrapper } = await view(iam)
    await fillName(wrapper, 'ci')
    await submit(wrapper)
    await flushPromises()
    const dialog = document.body.querySelector('[role="dialog"]')!
    expect(dialog.textContent).toContain('Catalog')
  })

  it.each([
    ['name_taken', 409, 'You already have a token with that name.'],
    ['too_many_tokens', 409, 'You have too many tokens.'],
    ['invalid_grants', 400, 'A role you selected is no longer available'],
  ])(
    'shows the message of IAM code %s in the language of the page',
    async (code, status, text) => {
      const iam = fakeIam({
        createToken: vi.fn(async () => {
          throw new IamError(status, code, 'English from IAM')
        }),
      })
      const { wrapper } = await view(iam)
      await fillName(wrapper, 'ci')
      await submit(wrapper)
      await flushPromises()
      expect(wrapper.text()).toContain(text)
      expect(wrapper.text()).not.toContain('English from IAM')
      expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    },
  )

  it('does not log the value', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
      (method) => vi.spyOn(console, method).mockImplementation(() => {}),
    )
    const { wrapper } = await view()
    await fillName(wrapper, 'ci')
    await submit(wrapper)
    await flushPromises()
    for (const spy of spies) {
      expect(JSON.stringify(spy.mock.calls)).not.toContain('odh_pat_s3cret')
    }
    vi.restoreAllMocks()
  })
})
