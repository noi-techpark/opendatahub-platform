import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadStoreScripts, loadWidget, WidgetLoadError } from './loader.ts'
import { manifestById, manifests, trustedElementTags } from './manifests.ts'
import type { WebcomponentManifest } from './types.ts'
import { mapPin } from '../../test/store-widgets.ts'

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

describe('the trusted elements', () => {
  it('pin each file by address and hash and send no credentials', async () => {
    void loadWidget({ ...manifest, tag: 'odh-pinned-check' })
    await Promise.resolve()
    const [script] = scripts
    expect(script!.type).toBe('module')
    expect(script!.getAttribute('src')).toBe(manifest.scripts[0]!.url)
    expect(script!.integrity).toBe(manifest.scripts[0]!.integrity)
    expect(script!.crossOrigin).toBe('anonymous')
    expect(script!.referrerPolicy).toBe('no-referrer')
  })

  it.each(
    webcomponents
      .filter((entry) => entry.delivery === 'packaged')
      .map((entry) => [entry.tag, entry] as const),
  )(
    '%s is on the console origin under an immutable path with its integrity hash',
    (_tag, entry) => {
      expect(entry.scripts).toEqual([
        {
          url: `/widgets/${entry.tag}@${entry.version}.js`,
          integrity: expect.stringMatching(/^sha384-[A-Za-z0-9+/]+=*$/),
        },
      ])
    },
  )

  it('load a trusted store element in the page from the pinned files and nothing else', async () => {
    const map = manifestById('odh-map-view') as WebcomponentManifest
    expect(map.delivery).toBe('store')
    void loadWidget(map)
    await Promise.resolve()
    expect(scripts).toHaveLength(1)
    expect(scripts[0]!.getAttribute('src')).toBe(mapPin.scripts[0]!.url)
    expect(scripts[0]!.integrity).toBe(mapPin.scripts[0]!.integrity)
    expect(scripts[0]!.crossOrigin).toBe('anonymous')
  })

  it('load every pinned file of a store version, in order, and define the element only after the last', async () => {
    const widget: WebcomponentManifest = {
      ...manifest,
      tag: 'odh-two-files',
      delivery: 'store',
      scripts: [
        {
          url: 'https://cdn.example/a.js',
          integrity: `sha384-${'A'.repeat(64)}`,
        },
        {
          url: 'https://cdn.example/b.js',
          integrity: `sha384-${'B'.repeat(64)}`,
        },
      ],
    }
    const loading = loadWidget(widget)
    await Promise.resolve()
    expect(scripts.map((script) => script.getAttribute('src'))).toEqual([
      'https://cdn.example/a.js',
    ])
    scripts[0]!.dispatchEvent(new Event('load'))
    await Promise.resolve()
    expect(scripts.map((script) => script.integrity)).toEqual(
      widget.scripts.map((script) => script.integrity),
    )
    class TwoFiles extends HTMLElement {}
    customElements.define(widget.tag, TwoFiles)
    scripts[1]!.dispatchEvent(new Event('load'))
    await expect(loading).resolves.toBe(TwoFiles)
  })

  it('are the two trusted elements and nothing else: a link to a table is not a webcomponent', () => {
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
  it('adds one script per tag and resolves with the class it defined', async () => {
    const widget = entry()
    const first = loadWidget(widget)
    expect(loadWidget(widget)).toBe(first)
    await Promise.resolve()
    expect(scripts).toHaveLength(1)
    class Defined extends HTMLElement {}
    customElements.define(widget.tag, Defined)
    scripts[0]!.dispatchEvent(new Event('load'))
    await expect(first).resolves.toBe(Defined)
    await expect(loadWidget(widget)).resolves.toBe(Defined)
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
    await expect(retried).resolves.toBe(customElements.get(widget.tag))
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

  it('refuses a tag something else defined before its pinned files, and loads nothing', async () => {
    customElements.define('odh-already-there', class extends HTMLElement {})
    const entry = { ...manifest, tag: 'odh-already-there' }
    const error = await loadWidget(entry).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(WidgetLoadError)
    expect((error as WidgetLoadError).reason).toBe('taken')
    expect(scripts).toHaveLength(0)
  })
})

describe('loadStoreScripts', () => {
  it('refuses the tag of a trusted element and runs nothing', async () => {
    const error = await loadStoreScripts(
      'odh-map-view',
      [
        {
          url: 'https://cdn.example/x.js',
          integrity: 'sha384-x',
          module: true,
        },
      ],
      trustedElementTags,
    ).catch((e: unknown) => e)
    expect((error as WidgetLoadError).reason).toBe('taken')
    expect(scripts).toHaveLength(0)
  })
})
