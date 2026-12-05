import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { server } from '../../../test/mocks/server.ts'
import { button, field } from '../../../test/queries.ts'
import { mountApp, settle } from '../../../test/support.ts'
import {
  enterText,
  pickRow,
  typeInto,
} from '@opendatahub/catalog-ui/testing/search-select'

let cleanup: (() => void) | undefined
const requests: { method: string; url: URL; body?: unknown }[] = []

beforeEach(() => {
  requests.length = 0
  server.events.on('request:start', async ({ request }) => {
    const body = ['PUT', 'POST'].includes(request.method)
      ? await request.clone().json()
      : undefined
    requests.push({ method: request.method, url: new URL(request.url), body })
  })
})

afterEach(() => {
  cleanup?.()
  cleanup = undefined
  server.events.removeAllListeners()
})

async function open(path: string) {
  const mounted = await mountApp(path)
  cleanup = mounted.cleanup
  await settle(10)
  return mounted
}

type Wrapper = Awaited<ReturnType<typeof open>>['wrapper']

const titles = (wrapper: Wrapper) =>
  wrapper.findAll('tbody tr a').map((link) => link.text())

const stateText = (wrapper: Wrapper) =>
  wrapper.find('[data-testid="changelog-state"]').text()

describe('the changelog list', () => {
  it('is a section of the catalog after the timeseries index', async () => {
    const { wrapper } = await open('/catalog/changelog')
    const items = wrapper
      .findAll('nav a')
      .map((link) => link.text())
      .filter((text) => ['Timeseries index', 'Changelog'].includes(text))
    expect(items).toEqual(['Timeseries index', 'Changelog'])
  })

  it('lists every entry with its state, and the drafts alone on request', async () => {
    const { wrapper, router } = await open('/catalog/changelog')
    expect(titles(wrapper)).toEqual([
      'Parking stations gain a field',
      'The flat endpoint drops scode',
    ])
    expect(wrapper.find('tbody').text()).toContain('Draft')
    expect(wrapper.find('tbody').text()).toContain('Published')

    await button(wrapper, 'Draft').trigger('click')
    await settle(8)
    expect(router.currentRoute.value.query.state).toBe('draft')
    expect(titles(wrapper)).toEqual(['Parking stations gain a field'])
    const asked = requests.filter(
      (request) => request.url.pathname === '/v1/admin/changelog',
    )
    expect(asked.at(-1)!.url.searchParams.getAll('state')).toEqual(['draft'])
  })

  it('asks the catalog for the titles that match the search once typing pauses', async () => {
    const { wrapper, router } = await open('/catalog/changelog?page=1')
    await field(wrapper, 'Search titles').setValue('FLAT')
    await vi.waitFor(() =>
      expect(titles(wrapper)).toEqual(['The flat endpoint drops scode']),
    )
    const searched = requests.filter((request) =>
      request.url.searchParams.has('q'),
    )
    expect(
      searched.map((request) => request.url.searchParams.get('q')),
    ).toEqual(['FLAT'])
    await vi.waitFor(() =>
      expect(router.currentRoute.value.query).toMatchObject({ q: 'FLAT' }),
    )
    await field(wrapper, 'Search titles').setValue('nothing')
    await vi.waitFor(() =>
      expect(wrapper.text()).toContain('No entry matches “nothing”.'),
    )
  })
})

describe('the changelog editor', () => {
  it('writes a new draft with a UUIDv7 and shows the state the catalog gives back', async () => {
    const { wrapper, router } = await open('/catalog/changelog/new')
    expect(stateText(wrapper)).toContain('Not saved yet')
    await field(wrapper, 'Title (English)').setValue('Parking gets a field')
    await button(wrapper, 'Add subject').trigger('click')
    await settle()
    await typeInto(field(wrapper, 'Collection'), 'parking')
    await pickRow('collection:parking-stations')
    expect(wrapper.find('#preview').text()).toContain('Parking gets a field')

    await wrapper.find('form').trigger('submit')
    await settle(12)
    const put = requests.find((request) => request.method === 'PUT')!
    expect(put.url.pathname).toMatch(
      /^\/v1\/changelog\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-/,
    )
    expect(put.body).toEqual({
      kind: 'change',
      severity: 'info',
      title: { en: 'Parking gets a field' },
      subjects: [{ type: 'collection', id: 'parking-stations' }],
    })
    await vi.waitFor(() =>
      expect(router.currentRoute.value.path).toBe(
        put.url.pathname.replace('/v1', '/catalog'),
      ),
    )
    await settle(8)
    expect(stateText(wrapper)).toContain('Draft')
  })

  it('publishes a draft with a time a little in the past, so the catalog reads it as published', async () => {
    const { wrapper } = await open(
      '/catalog/changelog/0193f0a1-5c2e-7d41-9b3a-000000000001',
    )
    expect(stateText(wrapper)).toContain('Draft')
    const before = Date.now()
    await button(wrapper, 'Publish now').trigger('click')
    await wrapper.find('form').trigger('submit')
    await settle(12)
    const put = requests.find((request) => request.method === 'PUT')!
    const publishedAt = (put.body as { publishedAt: string }).publishedAt
    expect(new Date(publishedAt).getTime()).toBeLessThan(before)
    expect(stateText(wrapper)).toContain('Published')
  })

  it('says what the catalog refused', async () => {
    server.use(
      http.put('*/v1/changelog/:id', () =>
        HttpResponse.json(
          {
            title: 'Bad Request',
            status: 400,
            detail: 'subjects[0]: operation is taken only by a data service',
          },
          {
            status: 400,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      ),
    )
    const { wrapper } = await open(
      '/catalog/changelog/0193f0a1-5c2e-7d41-9b3a-000000000001',
    )
    await field(wrapper, 'Title (English)').setValue('Changed')
    await wrapper.find('form').trigger('submit')
    await settle(8)
    expect(wrapper.text()).toContain(
      'subjects[0]: operation is taken only by a data service',
    )
  })

  it('previews the body sanitised and keeps the operation and fields of a data service behind a disclosure', async () => {
    const { wrapper } = await open(
      '/catalog/changelog/0193f0a1-5c2e-7d41-9b3a-000000000002',
    )
    const preview = wrapper.find('#preview')
    expect(preview.find('strong').text()).toBe('code')
    const toggle = wrapper.get('#subjects button[aria-expanded]')
    expect(toggle.text()).toBe('Operation and field changes')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(wrapper.get('#subjects [role="region"]').text()).toContain(
      'Operation',
    )
    await field(wrapper, 'Body (English)').setValue('<p onclick="x()">Hi</p>')
    await settle()
    expect(preview.html()).not.toContain('onclick')
    expect(wrapper.text()).toContain(
      'Not allowed, refused on save: onclick on <p>.',
    )
  })

  it('asks for the end of a maintenance window only for maintenance', async () => {
    const { wrapper } = await open('/catalog/changelog/new')
    expect(() => field(wrapper, 'Window ends')).toThrow()
    await field(wrapper, 'Kind').setValue('maintenance')
    await settle()
    expect(field(wrapper, 'Window ends').exists()).toBe(true)
  })

  it('deletes an entry and returns to the list', async () => {
    const { wrapper, router } = await open(
      '/catalog/changelog/0193f0a1-5c2e-7d41-9b3a-000000000001',
    )
    await button(wrapper, 'Delete…').trigger('click')
    await settle(2)
    Array.from(
      document.body.querySelectorAll<HTMLButtonElement>(
        '[role="dialog"] button',
      ),
    )
      .find((item) => item.textContent?.trim() === 'Delete')!
      .click()
    await settle(10)
    expect(requests.some((request) => request.method === 'DELETE')).toBe(true)
    expect(router.currentRoute.value.path).toBe('/catalog/changelog')
    expect(titles(wrapper)).toEqual(['The flat endpoint drops scode'])
  })

  it('says when no entry has the id', async () => {
    const { wrapper } = await open('/catalog/changelog/unknown')
    expect(wrapper.text()).toContain('Entry not found')
  })
})

describe('the changelog editor, its dates and subjects', () => {
  it('offers Publish now until the entry is published, and clears an optional date', async () => {
    const draft = await open(
      '/catalog/changelog/0193f0a1-5c2e-7d41-9b3a-000000000001',
    )
    expect(() => button(draft.wrapper, 'Publish now')).not.toThrow()
    draft.cleanup()
    cleanup = undefined
    const { wrapper } = await open(
      '/catalog/changelog/0193f0a1-5c2e-7d41-9b3a-000000000002',
    )
    expect(() => button(wrapper, 'Publish now')).toThrow()
    await button(wrapper, 'Clear').trigger('click')
    await wrapper.find('form').trigger('submit')
    await settle(12)
    const put = requests.find((request) => request.method === 'PUT')!
    expect(put.body).not.toHaveProperty('effectiveAt')
  })

  it('marks a subject the catalog no longer lists', async () => {
    server.use(
      http.get('*/v1/admin/changelog/:id', () =>
        HttpResponse.json({
          id: '0193f0a1-5c2e-7d41-9b3a-000000000009',
          kind: 'removal',
          severity: 'breaking',
          title: { en: 'An old collection is gone' },
          subjects: [{ type: 'collection', id: 'retired-collection' }],
          state: 'draft',
          writerKind: 'human',
          writer: 'editor',
          writtenAt: '2026-12-02T10:00:00Z',
        }),
      ),
    )
    const { wrapper } = await open(
      '/catalog/changelog/0193f0a1-5c2e-7d41-9b3a-000000000009',
    )
    expect(wrapper.find('#subjects').text()).toContain(
      'No longer registered: the catalog lists no record with the id retired-collection.',
    )
  })

  it('takes a typed id while the registry is down and shows what the catalog refuses', async () => {
    server.use(
      http.get(
        '*/v1/collections',
        () => new HttpResponse(null, { status: 502 }),
      ),
    )
    const { wrapper } = await open('/catalog/changelog/new')
    expect(wrapper.find('#subjects').text()).toContain(
      'Part of the catalog could not be loaded.',
    )
    await field(wrapper, 'Title (English)').setValue('About a collection')
    await button(wrapper, 'Add subject').trigger('click')
    await settle()
    await enterText(field(wrapper, 'Collection'), 'no-such-collection')
    await wrapper.find('form').trigger('submit')
    await settle(12)
    const put = requests.find((request) => request.method === 'PUT')!
    expect((put.body as { subjects: unknown[] }).subjects).toEqual([
      { type: 'collection', id: 'no-such-collection' },
    ])
    expect(wrapper.text()).toContain(
      'subjects: collection no-such-collection is not registered',
    )
  })
})
