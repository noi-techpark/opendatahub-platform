import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadWidget, scriptFor, WidgetLoadError } from './loader.ts'
import { manifestById, manifests } from './manifests.ts'
import type { WebcomponentManifest } from './types.ts'

const webcomponents = manifests.filter(
  (manifest): manifest is WebcomponentManifest =>
    manifest.source === 'webcomponent',
)
const manifest = manifestById('odh-timeseries-chart') as WebcomponentManifest

// The environment would try to fetch a module script on append; the tests hold it and fire its events.
let scripts: HTMLScriptElement[] = []

beforeEach(() => {
  scripts = []
  vi.spyOn(document.head, 'append').mockImplementation((...nodes) => {
    scripts.push(...(nodes as HTMLScriptElement[]))
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('scriptFor', () => {
  it('pins the module by address and hash and sends no credentials', () => {
    const script = scriptFor(manifest)
    expect(script.type).toBe('module')
    expect(script.getAttribute('src')).toBe(manifest.url)
    expect(script.integrity).toMatch(/^sha384-[A-Za-z0-9+/]+=*$/)
    expect(script.integrity).toBe(manifest.integrity)
    expect(script.crossOrigin).toBe('anonymous')
    expect(script.referrerPolicy).toBe('no-referrer')
  })
})

describe('the catalogue the console serves', () => {
  const served = webcomponents.filter((entry) => !entry.store)

  it.each(served.map((entry) => [entry.tag, entry] as const))(
    '%s is on the console origin under an immutable path with its integrity hash',
    (_tag, entry) => {
      expect(entry.url).toBe(`/widgets/${entry.tag}@${entry.version}.js`)
      expect(entry.integrity).toMatch(/^sha384-[A-Za-z0-9+/]+=*$/)
    },
  )

  it('loads the map from the store at the address and hash the environment names', () => {
    const map = manifestById('odh-map-view') as WebcomponentManifest
    expect(map.store).toBe(true)
    const script = scriptFor(map)
    expect(script.getAttribute('src')).toMatch(
      /^http:\/\/webcomponents\.localhost:8800\/dist\/[^/]+\/1\.0\.0\/odh-map-view\.js$/,
    )
    expect(script.integrity).toMatch(/^sha384-[A-Za-z0-9+/]{64}$/)
    expect(script.crossOrigin).toBe('anonymous')
  })

  it('lists the curated two and nothing else: a link to a table is not a webcomponent', () => {
    expect(webcomponents.map((entry) => entry.tag).sort()).toEqual([
      'odh-map-view',
      'odh-timeseries-chart',
    ])
  })
})

// The loader remembers a tag, so each test loads a tag of its own.
let counter = 0
const entry = (): WebcomponentManifest => ({
  ...manifest,
  tag: `odh-test-widget-${counter++}`,
})

describe('loadWidget', () => {
  it('adds one script per tag and resolves when it loads', async () => {
    const widget = entry()
    const first = loadWidget(widget)
    expect(loadWidget(widget)).toBe(first)
    expect(scripts).toHaveLength(1)
    customElements.define(widget.tag, class extends HTMLElement {})
    scripts[0]!.dispatchEvent(new Event('load'))
    await expect(first).resolves.toBeUndefined()
  })

  it('rejects when the browser refuses the file, as it does for a hash mismatch', async () => {
    const failed = loadWidget(entry())
    scripts[0]!.dispatchEvent(new Event('error'))
    await expect(failed).rejects.toBeInstanceOf(WidgetLoadError)
    expect(scripts[0]!.isConnected).toBe(false)
  })

  it('tries again with a new script after a failure', async () => {
    const widget = entry()
    const failed = loadWidget(widget)
    scripts[0]!.dispatchEvent(new Event('error'))
    await failed.catch(() => undefined)
    const retried = loadWidget(widget)
    expect(scripts).toHaveLength(2)
    customElements.define(widget.tag, class extends HTMLElement {})
    scripts[1]!.dispatchEvent(new Event('load'))
    await expect(retried).resolves.toBeUndefined()
  })

  it('rejects a file that loaded but defined no element, and says a retry cannot help', async () => {
    const widget = entry()
    const loading = loadWidget(widget)
    scripts[0]!.dispatchEvent(new Event('load'))
    const error = await loading.catch((e: unknown) => e)
    expect(error).toBeInstanceOf(WidgetLoadError)
    expect((error as WidgetLoadError).retryable).toBe(false)
    expect(scripts[0]!.isConnected).toBe(false)
  })

  it('marks a failure of the network or the hash as retryable', async () => {
    const loading = loadWidget(entry())
    scripts[0]!.dispatchEvent(new Event('error'))
    const error = await loading.catch((e: unknown) => e)
    expect((error as WidgetLoadError).retryable).toBe(true)
  })

  it('adds no script for an element that is already defined', async () => {
    customElements.define('odh-already-there', class extends HTMLElement {})
    const entry = { ...manifest, tag: 'odh-already-there' }
    await expect(loadWidget(entry)).resolves.toBeUndefined()
    expect(scripts).toHaveLength(0)
  })
})
