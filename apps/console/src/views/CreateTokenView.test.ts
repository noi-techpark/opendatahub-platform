import { IamError } from '@opendatahub/api'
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

async function view(iam = fakeIam()) {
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
      plugins: [
        ...appPlugins({ signedIn: true, access: [catalogAccess], iam }),
        router,
      ],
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
  label: string,
) =>
  wrapper
    .findAll('fieldset')
    .find((fieldset) => fieldset.get('legend').text() === label)!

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

  it('offers every API IAM lists, with the roles the person may pick', async () => {
    const { wrapper } = await view()
    const legends = wrapper.findAll('legend').map((legend) => legend.text())
    expect(legends).toEqual(['Catalog', 'Content API'])
    expect(group(wrapper, 'Content API').text()).toContain(
      'You hold no selectable role on this API.',
    )
    expect(group(wrapper, 'Catalog').text()).toContain(
      'Always included: catalog-basic',
    )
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
