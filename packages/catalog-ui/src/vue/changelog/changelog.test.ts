import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import type {
  ChangelogFilters,
  SubjectRegistry,
} from '../../core/changelog/index.ts'
import { changelogEntry } from '../../../test/changelog.ts'
import { fakeClient, ok, problem } from '../../../test/support.ts'
import {
  enterText,
  listedRows,
  pickRow,
  typeInto,
} from '../../../test/search-select.ts'
import {
  ChangelogBody,
  ChangelogFeed,
  ChangelogRow,
  ChangelogSubjectLinks,
  ChangelogSubjectPicker,
  discoveryLinks,
  provideChangelogLinks,
  useChangelogFeed,
  type ChangelogLinks,
} from './index.ts'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-04T12:00:00Z'))
})
afterEach(() => vi.useRealTimers())

function withLinks(
  component: unknown,
  props: object,
  links?: ChangelogLinks,
  attached = false,
) {
  return mount(
    defineComponent({
      setup() {
        if (links) provideChangelogLinks(links)
        return () => h(component as never, props)
      },
    }),
    attached ? { attachTo: document.body } : {},
  )
}

describe('ChangelogRow', () => {
  it('shows the breaking tag, the title linked to the entry, the subjects and the urgent date', () => {
    const row = withLinks(ChangelogRow, { entry: changelogEntry(), lang: 'en' })
    expect(row.text()).toContain('Breaking')
    expect(row.text()).not.toContain('Notice')
    const title = row.get('h3 a')
    expect(title.text()).toBe('The flat station endpoint drops scode')
    expect(title.attributes('href')).toBe(
      '/changelog/0193f0a1-5c2e-7d41-9b3a-2e6f8c1d4a07',
    )
    expect(row.text()).toContain(
      'Open Data Hub timeseries API, Parking stations',
    )
    expect(row.get('p .text-danger').text()).toMatch(/^Takes effect /)
  })

  it('keeps the details closed until their toggle opens them', async () => {
    const row = withLinks(
      ChangelogRow,
      { entry: changelogEntry(), lang: 'en' },
      undefined,
      true,
    )
    const toggle = row.get('button[aria-expanded]')
    expect(toggle.text()).toBe('Details')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(row.get('[role=region]').isVisible()).toBe(false)
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(row.get('[role=region]').isVisible()).toBe(true)
    expect(row.get('[role=region]').text()).toContain('Field changes')
    row.unmount()
  })

  it('follows its open prop', async () => {
    const row = mount(ChangelogRow, {
      props: { entry: changelogEntry(), lang: 'en', open: true },
    })
    const toggle = () => row.get('button[aria-expanded]')
    expect(toggle().attributes('aria-expanded')).toBe('true')
    await row.setProps({ open: false })
    expect(toggle().attributes('aria-expanded')).toBe('false')
  })

  it('reads the title in the language and falls back to English, saying so on the body', () => {
    const entry = changelogEntry({ body: { en: '<p>Use <b>code</b>.</p>' } })
    const row = withLinks(ChangelogRow, { entry, lang: 'de', open: true })
    expect(row.get('h3').attributes('lang')).toBe('de')
    expect(row.text()).toContain('nicht verfügbar')
  })

  it('names the field changes of the subjects that have them', () => {
    const row = withLinks(ChangelogRow, {
      entry: changelogEntry(),
      lang: 'en',
      open: true,
    })
    expect(row.text()).toContain('Field changes')
    expect(row.text()).toContain('GET /v2/flat/{stationType}')
    expect(row.text()).toContain('scode')
  })
})

describe('ChangelogBody', () => {
  it('drops what the allowlist refuses and never runs it', async () => {
    const entry = changelogEntry({
      body: {
        en: '<p onclick="x()">Hi <script>alert(1)</script><a href="javascript:x">l</a></p>',
      },
    })
    const body = withLinks(ChangelogBody, { entry, lang: 'en' })
    await flushPromises()
    const html = body.html()
    expect(html).toContain('<p>Hi <a rel="noreferrer">l</a></p>')
    expect(html).not.toContain('script')
    expect(html).not.toContain('onclick')
  })
})

describe('ChangelogSubjectLinks', () => {
  it('links a data service to its documentation, a collection into discovery, and names a gone record by id', () => {
    const entry = changelogEntry({
      subjects: [
        ...changelogEntry().subjects,
        { type: 'dataset', id: 'parking-stations.old' },
        { type: 'tool', id: 'databrowser', name: { en: 'Databrowser' } },
      ],
    })
    const links = withLinks(
      ChangelogSubjectLinks,
      { entry, lang: 'en' },
      discoveryLinks('https://discovery.example/'),
    )
    expect(links.findAll('a').map((a) => a.attributes('href'))).toEqual([
      'https://docs.example/timeseries',
      'https://discovery.example/collections/parking-stations',
    ])
    expect(links.text()).toContain('parking-stations.old')
    expect(links.text()).toContain('Open Data Hub timeseries API')
    expect(links.text()).toContain('Databrowser')
  })
})

describe('a data service whose documentation is not https', () => {
  it('is named without a link', () => {
    const [service] = changelogEntry().subjects
    const links = discoveryLinks('')
    expect(
      links.subject({ ...service!, url: 'javascript:alert(1)' }),
    ).toBeUndefined()
    expect(
      links.subject({ ...service!, url: 'http://docs.example' }),
    ).toBeUndefined()
    expect(links.subject(service!)).toBe('https://docs.example/timeseries')
  })
})

describe('ChangelogSubjectPicker', () => {
  const loaded: SubjectRegistry = {
    options: [
      { key: 'collection:a', type: 'collection', id: 'a', name: 'Parking' },
      { key: 'provider:a', type: 'provider', id: 'a', name: 'Parking' },
    ],
    unavailable: [],
  }

  afterEach(() => document.body.replaceChildren())

  const field = (picker: ReturnType<typeof mount>) =>
    picker.get('input[role=combobox]')

  it('lists each record by name with its type, emits the picked one and empties the field', async () => {
    const picker = mount(ChangelogSubjectPicker, {
      props: {
        registry: loaded,
        lang: 'en',
        label: 'Subject',
        clearOnPick: true,
      },
      attachTo: document.body,
    })
    await typeInto(field(picker), 'park')
    expect(listedRows()).toEqual(['ParkingCollection', 'ParkingProvider'])
    await pickRow('provider:a')
    expect(picker.emitted('pick')).toEqual([['provider:a']])
    expect(
      (picker.get('input[role=combobox]').element as HTMLInputElement).value,
    ).toBe('')
    picker.unmount()
  })

  it('narrows the list to what was typed and says when nothing matches', async () => {
    const picker = mount(ChangelogSubjectPicker, {
      props: {
        registry: loaded,
        lang: 'de',
        label: 'Thema',
        clearOnPick: true,
      },
      attachTo: document.body,
    })
    await typeInto(field(picker), 'xyz')
    expect(listedRows()).toEqual([])
    expect(document.body.textContent).toContain('Keine Treffer')
    picker.unmount()
  })

  it('keeps a stored key the registry does not list, by its name', async () => {
    const picker = mount(ChangelogSubjectPicker, {
      props: {
        registry: loaded,
        lang: 'en',
        label: 'Collection',
        type: 'collection',
        modelValue: 'collection:stored',
        text: 'Stored',
      },
      attachTo: document.body,
    })
    expect(
      (picker.get('input[role=combobox]').element as HTMLInputElement).value,
    ).toBe('Stored')
    expect(picker.emitted('update:modelValue')).toBeUndefined()
    await typeInto(field(picker), 'Park')
    await pickRow('collection:a')
    expect(picker.emitted('update:modelValue')!.at(-1)).toEqual([
      'collection:a',
    ])
    expect(picker.emitted('update:text')!.at(-1)).toEqual(['Parking'])
    picker.unmount()
  })

  it('takes a typed id while the list of its type is unavailable', async () => {
    const picker = mount(ChangelogSubjectPicker, {
      props: {
        registry: { options: [], unavailable: ['collection'] },
        lang: 'en',
        label: 'Collection',
        type: 'collection',
      },
      attachTo: document.body,
    })
    await typeInto(field(picker), 'parking-stations')
    expect(listedRows()).toEqual(['Use “parking-stations”'])
    await pickRow({ custom: true })
    expect(picker.emitted('update:modelValue')!.at(-1)).toEqual([
      'collection:parking-stations',
    ])
    picker.unmount()
  })

  it('clears a chosen record with its clear button', async () => {
    const picker = mount(ChangelogSubjectPicker, {
      props: {
        registry: loaded,
        lang: 'it',
        label: 'Collection',
        type: 'collection',
        modelValue: 'collection:a',
        text: 'Parking',
      },
      attachTo: document.body,
    })
    await picker.get('button[aria-label="Svuota"]').trigger('click')
    expect(picker.emitted('update:modelValue')!.at(-1)).toEqual([undefined])
    picker.unmount()
  })

  it('keeps typed text that names no record in the field while a list is unavailable', async () => {
    const down: SubjectRegistry = { options: [], unavailable: ['tool'] }
    const picker = mount(ChangelogSubjectPicker, {
      props: {
        registry: down,
        lang: 'en' as const,
        label: 'Subject',
        'onUpdate:modelValue': (value: string | undefined) =>
          picker.setProps({ modelValue: value }),
      },
      attachTo: document.body,
    })
    await enterText(field(picker), 'databrowser')
    expect(picker.emitted('update:modelValue')).toBeUndefined()
    expect(picker.emitted('update:text')!.at(-1)).toEqual(['databrowser'])
    expect((field(picker).element as HTMLInputElement).value).toBe(
      'databrowser',
    )
    await enterText(field(picker), 'tool:databrowser')
    expect(picker.emitted('update:modelValue')!.at(-1)).toEqual([
      'tool:databrowser',
    ])
    picker.unmount()
  })
})

describe('ChangelogFeed', () => {
  it('shows loading, error with retry, empty, and the entries with the more link', async () => {
    const props = {
      entries: [],
      lang: 'en',
      state: 'loading',
      moreHref: '/changelog',
    }
    const feed = mount(ChangelogFeed, { props: props as never })
    expect(feed.get('[role=status]').text()).toBe('Loading changes…')
    expect(feed.find('a').exists()).toBe(false)

    await feed.setProps({ state: 'error' })
    await feed.get('button').trigger('click')
    expect(feed.emitted('retry')).toHaveLength(1)

    await feed.setProps({ state: 'ready' })
    expect(feed.text()).toContain('No changes for these subjects yet.')

    await feed.setProps({ entries: [changelogEntry()] })
    expect(feed.findAll('li')).toHaveLength(1)
    expect(feed.findAll('a').at(-1)!.text()).toBe('All changes')
  })
})

describe('useChangelogFeed', () => {
  it('reads the newest entries for the filters and again when they change', async () => {
    const asked: unknown[] = []
    let fail = false
    const client = fakeClient({
      GET: (_path, init) => {
        asked.push((init as { params: { query: unknown } }).params.query)
        return fail ? problem(500, 'down') : ok({ items: [changelogEntry()] })
      },
    })
    const filters = ref<ChangelogFilters>({
      subjects: ['collection:a'],
      kinds: [],
      severities: [],
    })
    let feed!: ReturnType<typeof useChangelogFeed>
    mount(
      defineComponent({
        setup() {
          feed = useChangelogFeed(client, filters, 3)
          return () => null
        },
      }),
    )
    await flushPromises()
    expect(feed.state.value).toBe('ready')
    expect(feed.entries.value).toHaveLength(1)
    expect(asked[0]).toEqual({
      subject: ['collection:a'],
      pagenumber: 1,
      pagesize: 3,
    })

    filters.value = { subjects: ['collection:a'], kinds: [], severities: [] }
    await flushPromises()
    expect(asked).toHaveLength(1)

    fail = true
    filters.value = { subjects: [], kinds: [], severities: ['breaking'] }
    await flushPromises()
    expect(asked[1]).toEqual({
      severity: ['breaking'],
      pagenumber: 1,
      pagesize: 3,
    })
    expect(feed.state.value).toBe('error')
  })
})
