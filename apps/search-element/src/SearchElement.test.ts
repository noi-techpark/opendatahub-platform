import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { cspNonce } from './main.ts'

afterEach(() => {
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

describe('odh-search', () => {
  it('is a search landmark with a labelled box, a button and the five categories', async () => {
    const { root } = await mount()
    expect(root.querySelector('form[role="search"]')).not.toBeNull()
    const label = root.querySelector('label')!
    expect(label.getAttribute('for')).toBe(root.querySelector('input')!.id)
    expect(label.textContent).toBe('Search the Open Data Hub catalog')
    expect(root.querySelector('button[type="submit"]')!.textContent).toBe(
      'Search',
    )
    expect(
      [...root.querySelectorAll('.chip')].map((chip) =>
        chip.textContent?.trim(),
      ),
    ).toEqual([
      'Mobility',
      'Tourism',
      'Environment',
      'Agriculture',
      'Municipality',
    ])
  })

  it('sends the visitor to discovery with the text', async () => {
    const { root, searches } = await mount({
      'discovery-url': 'http://discovery.localhost:8800',
    })
    type(root, 'bike sharing')
    root
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }))
    expect(searches).toHaveLength(1)
    expect(searches[0]!.detail.url).toBe(
      'http://discovery.localhost:8800/datasets?q=bike+sharing',
    )
  })

  it('adds the chosen category, and takes it away when chosen again', async () => {
    const { root, searches } = await mount({
      'discovery-url': 'https://d.example',
    })
    const chips = root.querySelectorAll<HTMLButtonElement>('.chip')
    chips[1]!.click()
    await nextTick()
    expect(chips[1]!.getAttribute('aria-pressed')).toBe('true')
    type(root, 'hiking')
    root
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }))
    expect(searches[0]!.detail.url).toBe(
      'https://d.example/datasets?q=hiking&category=tourism',
    )

    chips[1]!.click()
    await nextTick()
    expect(chips[1]!.getAttribute('aria-pressed')).toBe('false')
    root
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }))
    expect(searches[1]!.detail.url).toBe('https://d.example/datasets?q=hiking')
  })

  it('links the suggestions to searches', async () => {
    const { root } = await mount({ 'discovery-url': 'https://d.example' })
    const links = [...root.querySelectorAll('a')].map((a) => [
      a.textContent?.trim(),
      a.getAttribute('href'),
    ])
    expect(links).toContainEqual([
      'Air quality',
      'https://d.example/datasets?q=air+quality',
    ])
    expect(links).toHaveLength(6)
  })

  it('speaks the language of its attribute, else of the page', async () => {
    const italian = await mount({ lang: 'it' })
    expect(
      italian.root.querySelector('button[type="submit"]')!.textContent,
    ).toBe('Cerca')
    expect(italian.root.querySelector('.chip')!.textContent?.trim()).toBe(
      'Mobilità',
    )
    document.body.replaceChildren()
    document.documentElement.lang = 'de'
    const german = await mount()
    expect(
      german.root.querySelector('button[type="submit"]')!.textContent,
    ).toBe('Suchen')
  })

  it('refuses a discovery URL that is not http or https', async () => {
    const { root, searches } = await mount({
      'discovery-url': 'javascript:alert(1)',
    })
    type(root, 'x')
    root
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }))
    expect(searches[0]!.detail.url).toBe(
      'https://discovery.opendatahub.com/datasets?q=x',
    )
  })

  it('sends a suggestion through the same event, so the page can take it over', async () => {
    const { root, searches } = await mount({
      'discovery-url': 'https://d.example',
    })
    const link = [...root.querySelectorAll('a')].find(
      (a) => a.textContent?.trim() === 'Air quality',
    )!
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    link.dispatchEvent(click)
    expect(click.defaultPrevented).toBe(true)
    expect(searches).toHaveLength(1)
    expect(searches[0]!.detail).toMatchObject({
      url: 'https://d.example/datasets?q=air+quality',
      q: 'air quality',
    })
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

  describe('the state of the search', () => {
    const chips = (root: ShadowRoot) =>
      root.querySelectorAll<HTMLButtonElement>('.chip')

    it('tells the page the text and the category as they change', async () => {
      const { element, root } = await mount()
      const states: unknown[] = []
      element.addEventListener('odh-search-state', (event) =>
        states.push((event as CustomEvent).detail),
      )
      type(root, ' hiking ')
      await nextTick()
      chips(root)[1]!.click()
      await nextTick()
      expect(states).toEqual([
        { q: 'hiking', category: undefined },
        { q: 'hiking', category: 'tourism' },
      ])
    })

    it('starts from the q and category a host sets, and follows them', async () => {
      const { element, root } = await mount({
        q: 'parking',
        category: 'mobility',
      })
      expect(root.querySelector('input')!.value).toBe('parking')
      expect(chips(root)[0]!.getAttribute('aria-pressed')).toBe('true')
      element.setAttribute('q', 'trails')
      element.setAttribute('category', 'nonsense')
      await vi.waitFor(() =>
        expect(root.querySelector('input')!.value).toBe('trails'),
      )
      expect(chips(root)[0]!.getAttribute('aria-pressed')).toBe('false')
    })

    it('without url-prefix writes nothing to the address and reads nothing from it', async () => {
      window.history.replaceState(null, '', '/?q=park&category=tourism')
      const { root } = await mount()
      expect(root.querySelector('input')!.value).toBe('')
      type(root, 'bus')
      chips(root)[2]!.click()
      await new Promise((resolve) => setTimeout(resolve, 350))
      expect(window.location.search).toBe('?q=park&category=tourism')
    })

    it('with url-prefix writes the text and the category, and keeps the other parameters', async () => {
      window.history.replaceState(null, '', '/?utm_source=mail#top')
      const { root } = await mount({ 'url-prefix': 's.' })
      type(root, 'bus')
      chips(root)[1]!.click()
      await vi.waitFor(() =>
        expect(window.location.search).toBe(
          '?utm_source=mail&s.q=bus&s.category=tourism',
        ),
      )
      expect(window.location.hash).toBe('#top')
    })

    it('with url-prefix starts from the address and follows Back', async () => {
      window.history.replaceState(null, '', '/?s.q=park&s.category=mobility')
      const { root } = await mount({ 'url-prefix': 's.' })
      expect(root.querySelector('input')!.value).toBe('park')
      expect(chips(root)[0]!.getAttribute('aria-pressed')).toBe('true')
      window.history.replaceState(null, '', '/?s.q=trails&s.category=tourism')
      window.dispatchEvent(new PopStateEvent('popstate'))
      await vi.waitFor(() =>
        expect(root.querySelector('input')!.value).toBe('trails'),
      )
      expect(chips(root)[1]!.getAttribute('aria-pressed')).toBe('true')
      expect(chips(root)[0]!.getAttribute('aria-pressed')).toBe('false')
    })

    it('stops the input at the length the address holds, and writes no longer text', async () => {
      const { root } = await mount({ 'url-prefix': 's.' })
      expect(root.querySelector('input')!.maxLength).toBe(200)
      type(root, 'x'.repeat(201))
      await new Promise((resolve) => setTimeout(resolve, 350))
      expect(window.location.search).toBe('')
      expect(root.querySelector('input')!.value).toHaveLength(201)
    })

    it('with url-prefix says when the address would grow too long', async () => {
      const { root } = await mount({ 'url-prefix': 's.' })
      window.history.replaceState(null, '', `/${'p'.repeat(8100)}`)
      type(root, 'y'.repeat(200))
      await vi.waitFor(() =>
        expect(root.querySelector('.note')?.textContent).toContain('too long'),
      )
      await new Promise((resolve) => setTimeout(resolve, 100))
      expect(root.querySelector('input')!.value).toBe('y'.repeat(200))
    })

    it('keeps a refused text when a category is chosen next', async () => {
      const { root } = await mount({ 'url-prefix': 's.' })
      window.history.replaceState(null, '', `/${'p'.repeat(8100)}`)
      type(root, 'y'.repeat(200))
      await vi.waitFor(() => expect(root.querySelector('.note')).not.toBeNull())
      chips(root)[1]!.click()
      await new Promise((resolve) => setTimeout(resolve, 350))
      expect(root.querySelector('input')!.value).toBe('y'.repeat(200))
      expect(chips(root)[1]!.getAttribute('aria-pressed')).toBe('true')
      expect(root.querySelector('.note')).not.toBeNull()
      expect(window.location.search).toBe('')
      type(root, 'bus')
      await vi.waitFor(() =>
        expect(window.location.search).toBe('?s.q=bus&s.category=tourism'),
      )
      expect(root.querySelector('.note')).toBeNull()
      expect(chips(root)[1]!.getAttribute('aria-pressed')).toBe('true')
    })
  })
})
