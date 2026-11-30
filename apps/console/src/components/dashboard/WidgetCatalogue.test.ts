import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { appPlugins, catalogAccess } from '../../../test/support.ts'
import type { WebcomponentManifest } from '../../dashboard/types.ts'
import WidgetCatalogue from './WidgetCatalogue.vue'

const gated: WebcomponentManifest = {
  source: 'webcomponent',
  id: 'odh-gated',
  tag: 'odh-gated',
  version: '1.0.0',
  url: '/widgets/odh-gated@1.0.0.js',
  integrity: 'sha384-x',
  title: 'Gated widget',
  description: 'Only for editors.',
  category: 'charts',
  defaultSize: { w: 4, h: 3 },
  minSize: { w: 2, h: 2 },
  requiredRole: 'opendatahub-catalog:catalog-editor',
  options: { type: 'object', properties: {} },
}

vi.mock('../../dashboard/loader.ts', () => ({
  loadWidget: () => new Promise<void>(() => undefined),
}))
vi.mock('../../dashboard/manifests.ts', async (original) => {
  const real = await original<typeof import('../../dashboard/manifests.ts')>()
  return {
    ...real,
    offeredTo: (holder: Parameters<typeof real.offeredTo>[0]) =>
      real.offeredTo(holder, [...real.manifests, gated]),
  }
})

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ items: [], data: [] })),
  )
})

async function catalogue(roles: boolean, full = false) {
  const wrapper = mount(WidgetCatalogue, {
    props: { full },
    global: {
      plugins: appPlugins({
        signedIn: true,
        access: roles ? [catalogAccess] : [],
      }),
    },
    attachTo: document.body,
  })
  await flushPromises()
  await flushPromises()
  return wrapper
}

const titles = (wrapper: Awaited<ReturnType<typeof catalogue>>) =>
  wrapper.findAll('h3').map((heading) => heading.text())

describe('WidgetCatalogue', () => {
  it('lists the curated widgets and the console ones, and nothing that does not exist', async () => {
    const wrapper = await catalogue(false)
    expect(titles(wrapper)).toEqual(
      expect.arrayContaining([
        'Section title',
        'Text',
        'My tools',
        'Your access',
        'Tokens',
        'Link',
        'Map with dataset rail',
        'Time series chart',
      ]),
    )
    expect(wrapper.text()).not.toMatch(/usage|notifications|requests/i)
  })

  it('offers the link as a plain Link, not as a Databrowser widget', async () => {
    const wrapper = await catalogue(false)
    expect(wrapper.text()).not.toMatch(/databrowser/i)
  })

  it('lists the layout widgets first', async () => {
    const wrapper = await catalogue(false)
    expect(titles(wrapper).slice(0, 2)).toEqual(['Section title', 'Text'])
  })

  it('makes the whole card the target: one button per card, named for the widget', async () => {
    const wrapper = await catalogue(false)
    const cards = wrapper.findAll('li article')
    expect(cards.length).toBeGreaterThan(5)
    for (const card of cards) {
      const buttons = card.findAll('button')
      expect(buttons).toHaveLength(1)
      expect(buttons[0]!.attributes('aria-label')).toMatch(/^Preview and add /)
      expect(buttons[0]!.element.closest('h3')).not.toBeNull()
    }
  })

  it('opens the preview from any layout widget, with a placeholder the person edits', async () => {
    const wrapper = await catalogue(false)
    await wrapper
      .get('button[aria-label="Preview and add Section title"]')
      .trigger('click')
    expect(wrapper.text()).toContain('12 × 1 cells; resize it later')
  })

  it('does not offer a widget behind a role to a person without it, and does not name it', async () => {
    const wrapper = await catalogue(false)
    expect(titles(wrapper)).not.toContain('Gated widget')
    expect(wrapper.text()).not.toContain('Only for editors.')
    expect(wrapper.text()).toContain(
      'Some widgets are only offered to people with a role.',
    )
  })

  it('offers it, tagged with the role, to a person who holds it', async () => {
    const wrapper = await catalogue(true)
    expect(titles(wrapper)).toContain('Gated widget')
    expect(wrapper.text()).toContain(
      'Needs the role opendatahub-catalog:catalog-editor',
    )
  })

  it('filters by category and by search', async () => {
    const wrapper = await catalogue(false)
    await wrapper.get('input[type="search"], input').setValue('chart')
    await flushPromises()
    expect(titles(wrapper)).toEqual(['Time series chart'])
    await wrapper.get('input[type="search"], input').setValue('nothing like it')
    await flushPromises()
    expect(wrapper.text()).toContain('No widget matches “nothing like it”.')
  })

  it('previews a widget with its example options and adds it', async () => {
    const wrapper = await catalogue(false)
    const preview = wrapper
      .findAll('button')
      .find(
        (button) =>
          button.attributes('aria-label') ===
          'Preview and add Time series chart',
      )!
    await preview.trigger('click')
    expect(wrapper.text()).toContain('6 × 5 cells; resize it later')
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'Add to dashboard')!
      .trigger('click')
    expect(wrapper.emitted('add')).toEqual([['odh-timeseries-chart']])
  })

  it('refuses to add when the dashboard is full', async () => {
    const wrapper = await catalogue(false, true)
    await wrapper
      .findAll('button')
      .find(
        (button) =>
          button.attributes('aria-label') === 'Preview and add Tokens',
      )!
      .trigger('click')
    const add = wrapper
      .findAll('button')
      .find((button) => button.text() === 'Add to dashboard')!
    expect(add.attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('most widgets it can hold')
  })
})
