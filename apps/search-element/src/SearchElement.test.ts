import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { cspNonce } from './main.ts'

const catalog = vi.fn()

beforeEach(() => {
  catalog.mockReset()
  catalog.mockImplementation(async (request: Request) =>
    Response.json({
      items: [],
      total: request.url.includes('/v1/collections') ? 37 : 412,
    }),
  )
  vi.stubGlobal('fetch', catalog)
})

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.replaceChildren()
  document.documentElement.lang = 'en'
  window.history.replaceState(null, '', '/')
})

async function mount(attributes: Record<string, string> = {}) {
  const element = document.createElement('odh-search')
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value)
  }
  document.body.append(element)
  await nextTick()
  await nextTick()
  const root = element.shadowRoot!
  const searches: CustomEvent[] = []
  element.addEventListener('odh-search', (event) => {
    event.preventDefault()
    searches.push(event as CustomEvent)
  })
  return { element, root, searches }
}

function type(root: ShadowRoot, value: string) {
  const input = root.querySelector('input')!
  input.value = value
  input.dispatchEvent(new Event('input'))
}

function submit(root: ShadowRoot) {
  root
    .querySelector('form')!
    .dispatchEvent(new Event('submit', { cancelable: true }))
}

const description = (root: ShadowRoot) =>
  root.querySelector('.description')?.textContent?.trim()

describe('odh-search', () => {
  it('is a search landmark with a labelled box and a button, and no chips or popular searches', async () => {
    const { root } = await mount()
    expect(root.querySelector('form[role="search"]')).not.toBeNull()
    const label = root.querySelector('label')!
    expect(label.getAttribute('for')).toBe(root.querySelector('input')!.id)
    expect(label.textContent).toBe('Search the Open Data Hub catalog')
    expect(root.querySelector('button[type="submit"]')!.textContent).toBe(
      'Search',
    )
    expect(root.querySelectorAll('button')).toHaveLength(1)
    expect(root.querySelector('ul')).toBeNull()
    expect(root.textContent).not.toMatch(/Popular|Mobility|Tourism/)
  })

  describe('the hero', () => {
    it('shows the headline and the counts of collections and datasets, above the box', async () => {
      const { root } = await mount({ 'api-url': 'https://c.example' })
      await vi.waitFor(() =>
        expect(description(root)).toContain('37 collections'),
      )
      const title = root.querySelector('h1')!
      expect(title.textContent).toBe('Real data.\nReady to use.')
      expect(description(root)).toBe(
        '37 collections and 412 datasets on mobility, tourism, environment and agriculture. Open, standardised, always up to date.',
      )
      expect(
        title.compareDocumentPosition(root.querySelector('form')!) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    })

    it('asks the catalog for one collection and one dataset and takes the totals', async () => {
      await mount({ 'api-url': 'https://c.example' })
      await vi.waitFor(() => expect(catalog).toHaveBeenCalledTimes(2))
      const urls = catalog.mock.calls.map(
        ([request]) => (request as Request).url,
      )
      expect(urls.sort()).toEqual([
        'https://c.example/v1/collections?pagesize=1',
        'https://c.example/v1/datasets?pagesize=1',
      ])
    })

    it('reads the default catalog of the build when api-url is not set', async () => {
      await mount()
      await vi.waitFor(() => expect(catalog).toHaveBeenCalledTimes(2))
      expect(
        catalog.mock.calls.map(([request]) => (request as Request).url),
      ).toContain('https://catalog.default.example/v1/datasets?pagesize=1')
    })

    it('states the count without a number when the request fails', async () => {
      catalog.mockImplementation(
        async () => new Response('{}', { status: 503 }),
      )
      const { root } = await mount()
      await vi.waitFor(() => expect(catalog).toHaveBeenCalled())
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(description(root)).toBe(
        'Collections on mobility, tourism, environment and agriculture. Open, standardised, always up to date.',
      )
      expect(root.textContent).not.toMatch(/error|failed/i)
    })

    it('states the count without a number, and asks nothing, for an api-url that is not http(s)', async () => {
      const { root } = await mount({ 'api-url': 'javascript:alert(1)' })
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(catalog).not.toHaveBeenCalled()
      expect(description(root)).toMatch(/^Collections on mobility/)
    })

    it('formats the number in the language of the element', async () => {
      catalog.mockImplementation(async () => Response.json({ total: 12345 }))
      const { root } = await mount({ lang: 'de' })
      await vi.waitFor(() => expect(description(root)).toContain('12.345'))
      expect(description(root)).toMatch(
        /^12\.345 Sammlungen und 12\.345 Datensätze/,
      )
    })

    it('with hide-hero leaves the box alone and asks for no count', async () => {
      const { root } = await mount({ 'hide-hero': '' })
      expect(root.querySelector('h1')).toBeNull()
      expect(root.querySelector('.description')).toBeNull()
      expect(root.querySelector('input')).not.toBeNull()
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(catalog).not.toHaveBeenCalled()
    })
  })

  describe('the links', () => {
    const links = (root: ShadowRoot) =>
      [...root.querySelectorAll('.links a')].map((a) => [
        a.textContent?.trim(),
        a.getAttribute('href'),
      ])

    it('are not there without the links attribute, or with an empty array', async () => {
      expect((await mount()).root.querySelector('.links')).toBeNull()
      expect(
        (await mount({ links: '[]' })).root.querySelector('.links'),
      ).toBeNull()
    })

    it('show each label as a link under the box', async () => {
      const { root } = await mount({
        links:
          '[{"label":"Collections","href":"https://d.example/"},{"label":"Docs","href":"/docs"}]',
      })
      expect(links(root)).toEqual([
        ['Collections', 'https://d.example/'],
        ['Docs', '/docs'],
      ])
      const box = root.querySelector('form')!
      expect(
        box.compareDocumentPosition(root.querySelector('.links')!) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    })

    it('ignore malformed JSON and entries that are not http(s) or relative', async () => {
      expect(
        (await mount({ links: '[{' })).root.querySelector('.links'),
      ).toBeNull()
      const { root } = await mount({
        links: JSON.stringify([
          { label: 'Script', href: 'javascript:alert(1)' },
          { label: 'Data', href: 'data:text/html,x' },
          { label: 'Ok', href: 'http://d.example' },
        ]),
      })
      expect(links(root)).toEqual([['Ok', 'http://d.example']])
    })

    it('show a label as text, never as HTML', async () => {
      const { root } = await mount({
        links: '[{"label":"<img src=x onerror=alert(1)>","href":"/a"}]',
      })
      expect(root.querySelector('.links img')).toBeNull()
      expect(root.querySelector('.links a')!.textContent).toBe(
        '<img src=x onerror=alert(1)>',
      )
    })
  })

  it('sends the visitor to the search at the root of discovery with the text', async () => {
    const { root, searches } = await mount({
      'discovery-url': 'http://discovery.localhost:8800',
    })
    type(root, ' bike sharing ')
    submit(root)
    expect(searches).toHaveLength(1)
    expect(searches[0]!.detail).toEqual({
      url: 'http://discovery.localhost:8800/?q=bike+sharing',
      q: 'bike sharing',
    })
  })

  it('refuses a discovery URL that is not http or https', async () => {
    const { root, searches } = await mount({
      'discovery-url': 'javascript:alert(1)',
    })
    type(root, 'x')
    submit(root)
    expect(searches[0]!.detail.url).toBe(
      'https://discovery.default.example/?q=x',
    )
  })

  it('emits a cancelable event that crosses the shadow root, so the page can take the search over', async () => {
    const { root, searches } = await mount()
    type(root, 'x')
    submit(root)
    expect(searches[0]!.cancelable).toBe(true)
    expect(searches[0]!.bubbles).toBe(true)
    expect(searches[0]!.composed).toBe(true)
  })

  it('speaks the language of its attribute, else of the page', async () => {
    const italian = await mount({ lang: 'it' })
    expect(
      italian.root.querySelector('button[type="submit"]')!.textContent,
    ).toBe('Cerca')
    expect(italian.root.querySelector('h1')!.textContent).toBe(
      "Dati reali.\nPronti all'uso.",
    )
    document.body.replaceChildren()
    document.documentElement.lang = 'de'
    const german = await mount()
    expect(
      german.root.querySelector('button[type="submit"]')!.textContent,
    ).toBe('Suchen')
  })

  it('follows a change of the page language', async () => {
    document.documentElement.lang = 'en'
    const { root } = await mount()
    expect(root.querySelector('button[type="submit"]')!.textContent).toBe(
      'Search',
    )
    document.documentElement.lang = 'it'
    await vi.waitFor(() =>
      expect(root.querySelector('button[type="submit"]')!.textContent).toBe(
        'Cerca',
      ),
    )
    document.documentElement.lang = 'de'
    await vi.waitFor(() =>
      expect(root.querySelector('button[type="submit"]')!.textContent).toBe(
        'Suchen',
      ),
    )
  })

  it('reads the style nonce the page names in a meta tag', () => {
    expect(cspNonce()).toBeUndefined()
    const meta = document.createElement('meta')
    meta.name = 'csp-nonce'
    meta.content = ' abc123 '
    document.head.append(meta)
    expect(cspNonce()).toBe('abc123')
    meta.remove()
  })

  describe('the background image', () => {
    const band = (root: ShadowRoot) => root.querySelector<HTMLElement>('.band')!

    it('is plain without background-image', async () => {
      const { root } = await mount()
      expect(band(root).classList.contains('pictured')).toBe(false)
      expect(band(root).getAttribute('style')).toBeNull()
    })

    it('covers the band with the picture, resolved against the page, under the default veil', async () => {
      const { root } = await mount({ 'background-image': '/img/hero.jpg' })
      expect(band(root).classList.contains('pictured')).toBe(true)
      expect(band(root).style.getPropertyValue('--image')).toBe(
        `url("${new URL('/img/hero.jpg', document.baseURI).href}")`,
      )
      expect(band(root).style.getPropertyValue('--overlay')).toBe('60%')
    })

    it('takes a stronger veil, and never a weaker one than 0.6', async () => {
      const strong = await mount({
        'background-image': 'https://cdn.example/a.jpg',
        'background-overlay': '0.85',
      })
      expect(band(strong.root).style.getPropertyValue('--overlay')).toBe('85%')
      document.body.replaceChildren()
      const weak = await mount({
        'background-image': 'https://cdn.example/a.jpg',
        'background-overlay': '0.1',
      })
      expect(band(weak.root).style.getPropertyValue('--overlay')).toBe('60%')
    })

    it('ignores a picture that is not http(s) or relative', async () => {
      const { root } = await mount({
        'background-image': 'javascript:alert(1)',
      })
      expect(band(root).classList.contains('pictured')).toBe(false)
    })

    it('follows the attribute when it changes', async () => {
      const { element, root } = await mount()
      element.setAttribute('background-image', 'https://cdn.example/b.jpg')
      await nextTick()
      expect(band(root).style.getPropertyValue('--image')).toBe(
        'url("https://cdn.example/b.jpg")',
      )
      element.removeAttribute('background-image')
      await nextTick()
      expect(band(root).classList.contains('pictured')).toBe(false)
    })
  })

  describe('the state of the search', () => {
    it('tells the page the text as it changes', async () => {
      const { element, root } = await mount()
      const states: unknown[] = []
      element.addEventListener('odh-search-state', (event) =>
        states.push((event as CustomEvent).detail),
      )
      type(root, ' hiking ')
      await nextTick()
      type(root, 'hiking trails')
      await nextTick()
      expect(states).toEqual([{ q: 'hiking' }, { q: 'hiking trails' }])
    })

    it('starts from the q a host sets, and follows it', async () => {
      const { element, root } = await mount({ q: 'parking' })
      expect(root.querySelector('input')!.value).toBe('parking')
      element.setAttribute('q', 'trails')
      await vi.waitFor(() =>
        expect(root.querySelector('input')!.value).toBe('trails'),
      )
    })

    it('has no category attribute any more', async () => {
      const { root, searches } = await mount({
        category: 'mobility',
        'discovery-url': 'https://d.example',
      })
      type(root, 'x')
      submit(root)
      expect(searches[0]!.detail).toEqual({
        url: 'https://d.example/?q=x',
        q: 'x',
      })
    })

    it('without url-prefix writes nothing to the address and reads nothing from it', async () => {
      window.history.replaceState(null, '', '/?q=park')
      const { root } = await mount()
      expect(root.querySelector('input')!.value).toBe('')
      type(root, 'bus')
      await new Promise((resolve) => setTimeout(resolve, 350))
      expect(window.location.search).toBe('?q=park')
    })

    it('with url-prefix writes the text, and keeps the other parameters', async () => {
      window.history.replaceState(null, '', '/?utm_source=mail#top')
      const { root } = await mount({ 'url-prefix': 's.' })
      type(root, 'bus')
      await vi.waitFor(() =>
        expect(window.location.search).toBe('?utm_source=mail&s.q=bus'),
      )
      expect(window.location.hash).toBe('#top')
    })

    it('with url-prefix starts from the address and follows Back', async () => {
      window.history.replaceState(null, '', '/?s.q=park')
      const { root } = await mount({ 'url-prefix': 's.' })
      expect(root.querySelector('input')!.value).toBe('park')
      window.history.replaceState(null, '', '/?s.q=trails')
      window.dispatchEvent(new PopStateEvent('popstate'))
      await vi.waitFor(() =>
        expect(root.querySelector('input')!.value).toBe('trails'),
      )
    })

    it('stops the input at the length the address holds, and writes no longer text', async () => {
      const { root } = await mount({ 'url-prefix': 's.' })
      expect(root.querySelector('input')!.maxLength).toBe(200)
      type(root, 'x'.repeat(201))
      await new Promise((resolve) => setTimeout(resolve, 350))
      expect(window.location.search).toBe('')
      expect(root.querySelector('input')!.value).toHaveLength(201)
    })

    it('with url-prefix says when the address would grow too long, and keeps the typed text', async () => {
      const { root } = await mount({ 'url-prefix': 's.' })
      window.history.replaceState(null, '', `/${'p'.repeat(8100)}`)
      type(root, 'y'.repeat(200))
      await vi.waitFor(() =>
        expect(root.querySelector('.note')?.textContent).toContain('too long'),
      )
      await new Promise((resolve) => setTimeout(resolve, 100))
      expect(root.querySelector('input')!.value).toBe('y'.repeat(200))
      expect(window.location.search).toBe('')
    })

    it('goes back to following the address once a shorter text fits', async () => {
      const { root } = await mount({ 'url-prefix': 's.' })
      window.history.replaceState(null, '', `/${'p'.repeat(8100)}`)
      type(root, 'y'.repeat(200))
      await vi.waitFor(() => expect(root.querySelector('.note')).not.toBeNull())
      type(root, 'bus')
      await vi.waitFor(() => expect(window.location.search).toBe('?s.q=bus'))
      expect(root.querySelector('.note')).toBeNull()
      expect(root.querySelector('input')!.value).toBe('bus')
    })
  })
})
