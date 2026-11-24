import type { VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mountApp, settle } from '../../../test/support.ts'

let cleanup: (() => void) | undefined
const requests: { method: string; url: string; body?: unknown }[] = []
import { server } from '../../../test/mocks/server.ts'

beforeEach(() => {
  requests.length = 0
  server.events.on('request:start', async ({ request }) => {
    requests.push({
      method: request.method,
      url: new URL(request.url).pathname,
      body:
        request.method === 'POST'
          ? await request
              .clone()
              .json()
              .catch(() => undefined)
          : undefined,
    })
  })
})

afterEach(() => {
  cleanup?.()
  cleanup = undefined
  server.events.removeAllListeners()
})

async function open(path: string, roles?: string[]) {
  const mounted = await mountApp(path, roles ? { roles } : {})
  cleanup = mounted.cleanup
  await settle(8)
  return mounted
}

function button(wrapper: VueWrapper, text: string) {
  const found = wrapper
    .findAll('button')
    .find((item) => item.text().includes(text))
  if (!found) throw new Error(`No button ${text}`)
  return found
}

describe('the dataset projection', () => {
  it('shows the projection status and queues "project now"', async () => {
    const { wrapper } = await open('/catalog/datasets/parking-stations')
    expect(wrapper.find('#projection').text()).toContain('20 Nov 2026')
    await button(wrapper, 'Project now').trigger('click')
    await settle()
    const post = requests.find((request) => request.method === 'POST')!
    expect(post.url).toBe('/orchestrator/flow-runs')
    expect(post.body).toEqual({
      flow: 'projection',
      datasetId: 'parking-stations',
      force: false,
    })
    expect(wrapper.text()).toContain('Projection queued.')
  })

  it('adds the section to the navigation, only with a pipeline role', async () => {
    const operator = await open('/catalog/datasets/parking-stations')
    const links = () =>
      operator.wrapper
        .findAll('nav[aria-label] a[href^="#"]')
        .map((link) => link.attributes('href'))
    expect(links()).toContain('#projection')
    operator.cleanup()
    cleanup = undefined
    requests.length = 0
    const editor = await open('/catalog/datasets/parking-stations', [
      'catalog-editor',
    ])
    expect(editor.wrapper.find('#projection').exists()).toBe(false)
    expect(editor.wrapper.text()).not.toContain('Project now')
    expect(
      requests.filter((request) => request.url.startsWith('/orchestrator')),
    ).toEqual([])
  })
})

describe('the engine sections of a distribution', () => {
  it('lists the slices flows wrote with status and versions', async () => {
    const { wrapper } = await open(
      '/catalog/distributions/sta-public-transport.siri-et',
    )
    const enhancements = wrapper.find('#enhancements')
    const rows = enhancements.findAll('tbody tr')
    expect(rows.map((row) => row.find('td').text())).toEqual(['fetch', 'siri'])
    expect(enhancements.text()).toContain(
      'no snapshot: the source did not answer',
    )
    expect(enhancements.text()).toContain('pipeline 1.4.0')
    expect(
      enhancements.find('a[href*="/catalog/pipelines/runs"]').exists(),
    ).toBe(true)
  })

  it('shows the recent probes with the operator fields', async () => {
    const { wrapper } = await open(
      '/catalog/distributions/parking-stations.inventory',
    )
    const probes = wrapper.find('#probes')
    expect(probes.findAll('thead th').map((cell) => cell.text())).toEqual([
      'Time',
      'HTTP status',
      'Latency',
      'Auth detected',
      'Rate limit',
      'Error',
    ])
    expect(probes.findAll('tbody tr')).toHaveLength(6)
    expect(probes.text()).toContain('184 ms')
  })

  it('does not offer the engine sections to an editor, and asks the engine for nothing', async () => {
    const { wrapper } = await open(
      '/catalog/distributions/parking-stations.inventory',
      ['catalog-editor'],
    )
    expect(wrapper.find('#probes').exists()).toBe(false)
    expect(wrapper.find('#enhancements').exists()).toBe(false)
    expect(wrapper.find('#engine-flows').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Recent probes')
    expect(
      requests.filter((request) => request.url.startsWith('/orchestrator')),
    ).toEqual([])
  })
})
