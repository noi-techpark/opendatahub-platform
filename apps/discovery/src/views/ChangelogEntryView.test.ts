import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { RouterView } from 'vue-router'
import { ApiError } from '@opendatahub/catalog-ui'
import { breakingRemoval } from '../../test/changelog.ts'
import { appPlugins, fakeCatalog, ok } from '../../test/support.ts'

async function open(entry: object | null) {
  const client = fakeCatalog({
    '/v1/changelog/{id}': () => {
      if (!entry) throw new ApiError(404, 'not found')
      return ok(entry)
    },
  })
  const { plugins, router } = appPlugins(client)
  await router.push(`/changelog/${breakingRemoval.id}`)
  const wrapper = mount(RouterView, {
    global: { plugins },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

describe('the page of a changelog entry', () => {
  it('shows the entry with its sanitised body, field changes and what it affects', async () => {
    const wrapper = await open(breakingRemoval)
    expect(wrapper.get('h1').text()).toBe('The flat endpoint drops scode')
    const text = wrapper.text()
    expect(text).toContain('Breaking')
    expect(text).toContain('Published')
    expect(text).toContain('Field changes')
    expect(text).toContain('scode')
    expect(wrapper.find('strong').text()).toBe('code')
    expect(wrapper.html()).not.toContain('<script')
    const aside = wrapper.get('aside')
    expect(aside.text()).toContain('Affects')
    expect(aside.text()).toContain('GET /v2/flat/{stationType}')
    expect(aside.findAll('a').map((link) => link.attributes('href'))).toEqual([
      'https://docs.example/timeseries',
      '/collections/parking-stations',
    ])
    expect(aside.text()).toContain('parking-stations.old')
    expect(aside.text()).toContain('no longer registered')
    wrapper.unmount()
  })

  it('says the entry is not there for an unknown, draft or scheduled id', async () => {
    const wrapper = await open(null)
    expect(wrapper.text()).toContain('Entry not found')
    expect(wrapper.find('a[href="/changelog"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
