import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { cspNonce } from './main.ts'

afterEach(() => {
  document.body.replaceChildren()
  document.documentElement.lang = 'en'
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
})
