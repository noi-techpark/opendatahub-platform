import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { appPlugins, fakeCatalog } from '../../test/support.ts'
import { useActiveFilters } from './use-active-filters.ts'
import { useSearchState } from './use-search-state.ts'

async function setup(path: string) {
  const { plugins, router } = appPlugins(fakeCatalog({}))
  await router.push(path)
  let filters!: ReturnType<typeof useActiveFilters>
  mount(
    defineComponent({
      setup() {
        filters = useActiveFilters(useSearchState())
        return () => h('div')
      },
    }),
    { global: { plugins } },
  )
  return { filters, router }
}

describe('useActiveFilters', () => {
  it('has a chip for each active filter, in the words of the page', async () => {
    const { filters } = await setup(
      '/datasets?category=mobility&standard=gtfs-rt&nature=archive&lifecycle=beta&license=CC0-1.0&closed=true&geospatial=false&from=2020&to=2022',
    )
    expect(filters.chips.value.map((chip) => chip.label)).toEqual([
      'Mobility',
      'GTFS-RT',
      'Archive',
      'Lifecycle: R&D / Beta',
      'CC0-1.0',
      'Upon request',
      'Geospatial: No',
      'Time coverage: 2020 – 2022',
    ])
  })

  it('writes the bounds of a drawn area into its chip', async () => {
    const shape =
      'POLYGON ((11.2 46.4, 11.6 46.4, 11.6 46.6, 11.2 46.6, 11.2 46.4))'
    const { filters } = await setup(
      `/datasets?shape=${encodeURIComponent(shape)}`,
    )
    expect(filters.chips.value).toEqual([
      { id: 'area', label: 'Area: 11.20, 46.40, 11.60, 46.60' },
    ])
  })

  it('takes a filter off by the id of its chip and keeps the others', async () => {
    const { filters, router } = await setup(
      '/datasets?q=x&category=mobility&category=tourism&closed=false',
    )
    await filters.remove('category:mobility')
    await filters.remove('closed')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({
      q: 'x',
      category: 'tourism',
    })
  })

  it('shows no chip for the text of the search or the order', async () => {
    const { filters } = await setup('/datasets?q=bike&sort=modified')
    expect(filters.chips.value).toEqual([])
  })

  it('gives a box its own chip beside the area, and takes either off alone', async () => {
    const shape =
      'POLYGON ((11.2 46.4, 11.6 46.4, 11.6 46.6, 11.2 46.6, 11.2 46.4))'
    const { filters, router } = await setup(
      `/datasets?shape=${encodeURIComponent(shape)}&bbox=10,45,12,47`,
    )
    expect(filters.chips.value).toEqual([
      { id: 'area', label: 'Area: 11.20, 46.40, 11.60, 46.60' },
      { id: 'bbox', label: 'Bounding box: 10.00, 45.00, 12.00, 47.00' },
    ])
    await filters.remove('bbox')
    await flushPromises()
    expect(router.currentRoute.value.query.bbox).toBeUndefined()
    expect(router.currentRoute.value.query.shape).toBeDefined()
  })
})
