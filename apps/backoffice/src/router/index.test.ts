import { afterEach, describe, expect, it } from 'vitest'
import { mountApp, settle } from '../../test/support.ts'

let cleanup: (() => void) | undefined

afterEach(() => {
  cleanup?.()
  cleanup = undefined
})

async function open(path: string, roles?: string[], accessFails = false) {
  const mounted = await mountApp(path, { roles, accessFails })
  cleanup = mounted.cleanup
  await settle(4)
  return mounted
}

function navLinks(wrapper: Awaited<ReturnType<typeof open>>['wrapper']) {
  return wrapper
    .findAll('nav[aria-label="Catalog sections"] a')
    .map((link) => link.attributes('href'))
}

describe('the backoffice router', () => {
  it('opens the first section an editor may use', async () => {
    const { router } = await open('/catalog')
    expect(router.currentRoute.value.path).toBe('/catalog/datasets')
  })

  it('lists the catalog and pipeline sections to a person who holds both', async () => {
    const { wrapper } = await open('/catalog/datasets')
    expect(navLinks(wrapper)).toEqual([
      '/catalog/datasets',
      '/catalog/distributions',
      '/catalog/data-services',
      '/catalog/tools',
      '/catalog/timeseries',
      '/catalog/pipelines/flows',
      '/catalog/pipelines/bindings',
      '/catalog/pipelines/distributions',
      '/catalog/pipelines/runs',
      '/catalog/pipelines/scripts',
    ])
    expect(
      wrapper
        .find('nav[aria-label="Catalog sections"] a[aria-current="page"]')
        .text(),
    ).toBe('Datasets')
  })

  it('shows an editor no pipeline section and a viewer no catalog section', async () => {
    const editor = await open('/catalog/datasets', ['catalog-editor'])
    expect(navLinks(editor.wrapper)).not.toContain('/catalog/pipelines/flows')
    editor.cleanup()
    cleanup = undefined
    const viewer = await open('/catalog/pipelines/runs', ['pipeline-viewer'])
    expect(navLinks(viewer.wrapper)).toEqual([
      '/catalog/pipelines/flows',
      '/catalog/pipelines/bindings',
      '/catalog/pipelines/distributions',
      '/catalog/pipelines/runs',
      '/catalog/pipelines/scripts',
    ])
  })

  it('sends a person without any catalog role to the no-access page', async () => {
    const { wrapper, router } = await open('/catalog/datasets', [])
    expect(router.currentRoute.value.path).toBe('/no-access')
    expect(wrapper.find('h1').text()).toBe('You have no role in the catalog')
    expect(navLinks(wrapper)).toEqual([])
    expect(wrapper.find('a[href="https://console.example"]').exists()).toBe(
      true,
    )
  })

  it('names the missing role and what the person holds', async () => {
    const { wrapper, router } = await open('/catalog/datasets', [
      'pipeline-operator',
    ])
    expect(router.currentRoute.value.path).toBe('/no-access')
    expect(router.currentRoute.value.query).toMatchObject({
      role: 'catalog-editor',
    })
    expect(wrapper.text()).toContain('It needs catalog-editor')
    expect(wrapper.text()).toContain('pipeline-operator')
  })

  it('says so when the access cannot be read, instead of claiming there is none', async () => {
    const { wrapper, router } = await open('/catalog/datasets', undefined, true)
    expect(router.currentRoute.value.path).toBe('/no-access')
    expect(wrapper.find('h1').text()).toBe('Your access could not be checked')
  })

  it('shows the not-found page for an unknown path without asking for roles', async () => {
    const { wrapper, router } = await open('/no/such/page')
    expect(router.currentRoute.value.path).toBe('/no/such/page')
    expect(wrapper.text()).toContain('Page not found')
  })

  it('titles the document with the page and the app', async () => {
    await open('/catalog/distributions')
    expect(document.title).toBe('Distributions · OpenDataHub Backoffice')
  })
})
