import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ChangelogElement from './ChangelogElement.vue'

const entry = {
  id: '0193f0a1-5c2e-7d41-9b3a-2e6f8c1d4a07',
  kind: 'maintenance',
  severity: 'notice',
  title: {
    en: 'The timeseries API is down for an hour',
    de: 'Wartung der API',
  },
  publishedAt: '2026-12-01T09:00:00Z',
  effectiveAt: '2026-12-10T08:00:00Z',
  effectiveUntil: '2026-12-10T09:00:00Z',
  body: { en: '<p>Plan <b>ahead</b>.</p>' },
  subjects: [],
}

function stubCatalog(items: unknown[] = [entry]) {
  const fetcher = vi.fn<(request: Request) => Promise<Response>>(
    async () =>
      new Response(
        JSON.stringify({ items, total: items.length, totalPages: 1 }),
        { headers: { 'content-type': 'application/json' } },
      ),
  )
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

afterEach(() => vi.unstubAllGlobals())

describe('<opendatahub-changelog>', () => {
  it('reads the catalog the page names with the filters of its attributes', async () => {
    const fetcher = stubCatalog()
    const element = mount(ChangelogElement, {
      props: {
        subjects: 'collection:parking-stations',
        kinds: 'maintenance',
        limit: '2',
        apiOrigin: 'https://api.example',
        lang: 'de',
      },
    })
    await flushPromises()
    expect(fetcher.mock.calls[0]![0].url).toBe(
      'https://api.example/v1/changelog?subject=collection%3Aparking-stations&kind=maintenance&pagenumber=1&pagesize=2',
    )
    expect(element.text()).toContain('Wartung der API')
    expect(element.text()).toContain('Wartung')
    expect(element.findAll('a').at(-1)!.attributes('href')).toBe(
      'https://discovery.default.example/changelog?subject=collection:parking-stations&kind=maintenance',
    )
  })

  it('falls back to the build’s catalog, five entries and English', async () => {
    const fetcher = stubCatalog()
    const element = mount(ChangelogElement)
    await flushPromises()
    expect(fetcher.mock.calls[0]![0].url).toBe(
      'https://catalog.default.example/v1/changelog?pagenumber=1&pagesize=5',
    )
    expect(element.get('a').attributes('href')).toBe(
      'https://discovery.default.example/changelog/0193f0a1-5c2e-7d41-9b3a-2e6f8c1d4a07',
    )
    expect(element.text()).toContain('Details')
  })

  it('offers to try again when the catalog cannot be read', async () => {
    let down = true
    const fetcher = vi.fn(async () =>
      down
        ? new Response('{}', { status: 502 })
        : new Response(JSON.stringify({ items: [], total: 0, totalPages: 0 }), {
            headers: { 'content-type': 'application/json' },
          }),
    )
    vi.stubGlobal('fetch', fetcher)
    const element = mount(ChangelogElement)
    await flushPromises()
    expect(element.text()).toContain('The changes could not be loaded.')
    down = false
    await element.get('button').trigger('click')
    await flushPromises()
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(element.text()).toContain('No changes for these subjects yet.')
  })
})
