import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { appPlugins } from '../../../test/support.ts'
import ChangelogWidget from './ChangelogWidget.vue'
import OptionsForm from './OptionsForm.vue'
import { nativeSchemas } from '@opendatahub/widgets/core'
import {
  listedRows,
  pickRow,
  typeInto,
} from '@opendatahub/catalog-ui/testing/search-select'

const entry = {
  id: '0193f0a1-5c2e-7d41-9b3a-2e6f8c1d4a07',
  kind: 'removal',
  severity: 'breaking',
  title: { en: 'The legacy id is removed' },
  publishedAt: '2026-12-01T09:00:00Z',
  subjects: [
    { type: 'collection', id: 'parking-stations', name: { en: 'Parking' } },
  ],
}

function answer(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

afterEach(() => vi.unstubAllGlobals())

describe('ChangelogWidget', () => {
  it('reads the entries of its prefilters anonymously and links into discovery', async () => {
    const fetcher = vi.fn<(request: Request) => Promise<Response>>(async () =>
      answer({
        items: [entry],
        total: 1,
        totalPages: 1,
        pagenumber: 1,
        pagesize: 3,
      }),
    )
    vi.stubGlobal('fetch', fetcher)
    const widget = mount(ChangelogWidget, {
      props: {
        options: {
          subjects: ['collection:parking-stations'],
          severities: ['breaking'],
          limit: '3',
        },
      },
      global: { plugins: appPlugins({ signedIn: true }) },
    })
    await flushPromises()
    const request = fetcher.mock.calls[0]![0]
    expect(request.url).toBe(
      'https://catalog.example/v1/changelog?subject=collection%3Aparking-stations&severity=breaking&pagenumber=1&pagesize=3',
    )
    expect(request.headers.get('authorization')).toBeNull()
    const links = widget.findAll('a').map((link) => link.attributes('href'))
    expect(links).toEqual([
      'https://discovery.example/changelog/0193f0a1-5c2e-7d41-9b3a-2e6f8c1d4a07',
      'https://discovery.example/changelog?subject=collection:parking-stations&severity=breaking',
    ])
  })
})

describe('the changelog widget options', () => {
  it('offers the subjects as chips and kinds and severities as checkboxes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (request: Request) =>
        answer(
          new URL(request.url).pathname === '/v1/providers'
            ? { items: [{ id: 'a22', name: 'A22' }] }
            : { items: [], totalPages: 1 },
        ),
      ),
    )
    const form = mount(OptionsForm, {
      props: {
        schema: nativeSchemas['console.changelog']!,
        part: 'advanced' as const,
        modelValue: {
          subjects: [],
          kinds: ['removal'],
          severities: [],
          limit: '5',
        },
      },
      global: { plugins: appPlugins({ signedIn: true }) },
    })
    await flushPromises()
    const removal = form.get('input[type="checkbox"]:checked')
    expect(removal.element.closest('label')?.textContent).toContain('Removal')
    await form.findAll('input[type="checkbox"]')[0]!.setValue(true)
    const emitted = form.emitted('update:modelValue')!.at(-1)![0] as Record<
      string,
      unknown
    >
    expect(emitted.kinds).toEqual(['release', 'removal'])
  })

  it('adds a subject picked by its type and name, and removes it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (request: Request) =>
        answer(
          new URL(request.url).pathname === '/v1/providers'
            ? { items: [{ id: 'a22', name: 'A22' }] }
            : { items: [], totalPages: 1 },
        ),
      ),
    )
    const form = mount(OptionsForm, {
      props: {
        schema: nativeSchemas['console.changelog']!,
        part: 'basic' as const,
        modelValue: { subjects: [], kinds: [], severities: [], limit: '5' },
        'onUpdate:modelValue': (value: Record<string, unknown>) =>
          form.setProps({ modelValue: value }),
      },
      global: { plugins: appPlugins({ signedIn: true }) },
      attachTo: document.body,
    })
    await flushPromises()
    await typeInto(form.get('input[role=combobox]'), 'A22')
    expect(listedRows()).toEqual(['A22Provider'])
    await pickRow('provider:a22')
    expect(form.props('modelValue').subjects).toEqual(['provider:a22'])
    await form
      .get('button[aria-label="Remove: A22 · Provider"]')
      .trigger('click')
    expect(form.props('modelValue').subjects).toEqual([])
    form.unmount()
  })
})
