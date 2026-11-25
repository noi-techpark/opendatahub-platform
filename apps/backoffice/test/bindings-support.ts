import { DOMWrapper, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach } from 'vitest'
import type { Role } from '../src/access/roles.ts'
import { mountApp, settle } from './support.ts'
import { server } from './mocks/server.ts'

export type Scope = VueWrapper | DOMWrapper<Element>

export interface Seen {
  method: string
  path: string
  search: URLSearchParams
  body?: unknown
}

export const operator: Role[] = ['catalog-editor', 'pipeline-operator']
export const viewer: Role[] = ['catalog-editor', 'pipeline-viewer']
export const author: Role[] = ['catalog-editor', 'pipeline-author']

/** Records the requests of every test of the file and unmounts what `open` mounted. */
export function useBindingsHarness() {
  const seen: Seen[] = []
  let cleanup: (() => void) | undefined

  beforeEach(() => {
    seen.length = 0
    server.events.on('request:start', async ({ request }) => {
      const url = new URL(request.url)
      seen.push({
        method: request.method,
        path: decodeURIComponent(url.pathname),
        search: url.searchParams,
        body: ['POST', 'PUT'].includes(request.method)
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

  async function open(path: string, roles?: Role[], wait = 10) {
    cleanup?.()
    const mounted = await mountApp(path, roles ? { roles } : {})
    cleanup = mounted.cleanup
    await settle(wait)
    return mounted
  }

  function requestsTo(method: string, path: string | RegExp) {
    return seen.filter(
      (item) =>
        item.method === method &&
        (typeof path === 'string' ? item.path === path : path.test(item.path)),
    )
  }

  return { open, requestsTo, seen }
}

export function button(wrapper: Scope, text: string) {
  const found = wrapper
    .findAll('button')
    .find(
      (item) =>
        item.text().includes(text) ||
        item.attributes('aria-label')?.includes(text),
    )
  if (!found) throw new Error(`No button ${text}`)
  return found
}

export function hasButton(wrapper: Scope, text: string) {
  return wrapper
    .findAll('button')
    .some(
      (item) =>
        item.text().includes(text) ||
        item.attributes('aria-label')?.includes(text),
    )
}

/** The page body, where the design system's dialogs are portaled. */
export function body() {
  return new DOMWrapper(document.body)
}

export function dialogOf(title: string) {
  const found = body()
    .findAll('[role="dialog"]')
    .find((item) => item.find('h2').text() === title)
  if (!found) throw new Error(`No dialog ${title}`)
  return found
}

export function hasDialog(title: string) {
  return body()
    .findAll('[role="dialog"]')
    .some((item) => item.find('h2').text() === title)
}

export function fieldOf(wrapper: Scope, label: string) {
  const found = wrapper.findAll('label').find(
    (item) =>
      item
        .text()
        .replace(/\s*·\s*optional$/, '')
        .trim() === label,
  )
  if (!found) throw new Error(`No field ${label}`)
  return wrapper.find(`#${CSS.escape(found.attributes('for')!)}`)
}

/** A choice of a radio group (the design system's chips): a button with the role `radio`. */
export function choice(wrapper: Scope, label: string) {
  const found = wrapper
    .findAll('[role="radio"]')
    .find((item) => item.text() === label)
  if (!found) throw new Error(`No choice ${label}`)
  return found
}

export const choices = (wrapper: Scope) =>
  wrapper.findAll('[role="radio"]').map((item) => item.text())

export const isChosen = (found: DOMWrapper<Element>) =>
  found.attributes('aria-checked') === 'true'

export const valueOf = (found: DOMWrapper<Element>) =>
  (found.element as HTMLInputElement).value

export const checkedOf = (found: DOMWrapper<Element>) =>
  (found.element as HTMLInputElement).checked

export const param = (wrapper: Scope, name: string) =>
  wrapper.find(`[data-param="${name}"]`)

export function card(wrapper: Scope, flow: string) {
  const found = wrapper.find(`article[data-flow="${flow}"]`)
  if (!found.exists()) throw new Error(`No card for ${flow}`)
  return found
}

export const pauseSwitch = (wrapper: Scope, flow: string) =>
  wrapper.find(
    `button[role="switch"][aria-label="${flow} for museums.pois active"]`,
  )

/** The row of a table that carries this text. */
export function rowWith(wrapper: Scope, text: string) {
  const found = wrapper
    .findAll('tbody tr')
    .find((item) => item.text().includes(text))
  if (!found) throw new Error(`No row with ${text}`)
  return found
}

/** The checkbox of the row that carries this text. */
export const boxOf = (wrapper: Scope, text: string) =>
  rowWith(wrapper, text).find('input[type="checkbox"]')

/** The rows of the bindings table as the text of their flow and what they apply to. */
export const rowTexts = (wrapper: Scope) =>
  wrapper.findAll('tbody tr').map((row) => row.text())
