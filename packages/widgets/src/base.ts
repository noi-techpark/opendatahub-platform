// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { kebab, normalizeOptions, parseAttribute } from './schema.ts'
import type { Options, WidgetSchema } from './schema.ts'

import type { Fetcher } from './base-types.ts'
import { resolveLanguage } from './language.ts'
import type { Language } from './language.ts'

export type { Fetcher }

export interface WidgetContext {
  root: ShadowRoot
  host: HTMLElement
  /** The normalised options at the time of the call. */
  options: () => Options
  fetcher: () => Fetcher
  /** The language of the element's `lang` attribute; a change of it mounts the widget again. */
  lang: () => Language
  /** Dispatches a composed `odh-widget-*` event on the host. */
  emit: (name: string, detail?: unknown) => void
}

export interface WidgetInstance {
  /** Called after every change of options; the widget updates what changed. */
  update: (options: Options) => void
  destroy: () => void
}

export interface WidgetSpec {
  schema: WidgetSchema
  /** CSS for the shadow root, after the shared base styles. */
  css: string
  mount: (ctx: WidgetContext) => WidgetInstance
}

/** Colours are the console's design tokens (RGB channels); a custom property set on any ancestor reaches the shadow root. */
export const baseCss = `
:host { display: block; box-sizing: border-box; height: 100%; min-height: 0; color: rgb(var(--color-ink, 31 33 37)); font-family: var(--font-sans, 'Inter', system-ui, sans-serif); font-size: 14px; line-height: 1.4; }
:host([hidden]) { display: none; }
*, *::before, *::after { box-sizing: border-box; }
button, input, select { font: inherit; color: inherit; }
button { cursor: pointer; }
:focus-visible { outline: 2px solid rgb(var(--color-focus, 80 116 47)); outline-offset: 2px; }
.sr-only { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
.muted { color: rgb(var(--color-ink-muted, 86 90 100)); }
.frame { display: flex; flex-direction: column; height: 100%; min-height: 0; background: rgb(var(--color-surface, 255 255 255)); }
.title { margin: 0; font-size: 16px; font-weight: 700; line-height: 1.25; }
.notice { margin: 0; padding: 12px; border: 1px solid rgb(var(--color-line, 227 228 231)); background: rgb(var(--color-surface-sunken, 250 250 250)); font-size: 13px; }
.notice.error { border-color: rgb(var(--color-danger, 209 41 83)); background: rgb(var(--color-danger-soft, 250 241 243)); }
`

const stylesheetCache = new WeakMap<WidgetSpec, CSSStyleSheet | string>()

function applyStyles(root: ShadowRoot, spec: WidgetSpec) {
  const css = baseCss + spec.css
  if (
    typeof CSSStyleSheet !== 'undefined' &&
    'replaceSync' in CSSStyleSheet.prototype &&
    'adoptedStyleSheets' in root
  ) {
    let sheet = stylesheetCache.get(spec)
    if (!(sheet instanceof CSSStyleSheet)) {
      sheet = new CSSStyleSheet()
      sheet.replaceSync(css)
      stylesheetCache.set(spec, sheet)
    }
    // Sheets another part of the element adopted, such as its tokens, outlive a restart.
    root.adoptedStyleSheets = [
      sheet,
      ...root.adoptedStyleSheets.filter((other) => other !== sheet),
    ]
    return
  }
  const style = document.createElement('style')
  style.textContent = css
  root.append(style)
}

/**
 * Registers the custom element `tag`. Options come from attributes named after the schema's properties
 * (kebab-case), from a JSON `config` attribute, and from the `config` property, in increasing priority.
 * The element renders once connected, re-renders when any of them changes and cleans up on disconnect.
 */
export function defineWidget(tag: string, spec: WidgetSpec) {
  if (customElements.get(tag)) return
  const props = Object.keys(spec.schema.properties)
  const attrFor = new Map(props.map((name) => [kebab(name), name]))

  class WidgetElement extends HTMLElement {
    static observedAttributes = [...attrFor.keys(), 'config', 'lang']
    #config: Options = {}
    #fetcher: Fetcher | undefined
    #instance: WidgetInstance | undefined
    #errors: string[] = []

    get config(): Options {
      return this.#config
    }

    set config(value: Options) {
      this.#config = value && typeof value === 'object' ? value : {}
      this.#refresh()
    }

    /** What `fetch` is replaced with; tests and the dashboard's journey inject mock data here. */
    get fetcher(): Fetcher {
      return this.#fetcher ?? ((input, init) => fetch(input, init))
    }

    set fetcher(value: Fetcher) {
      this.#fetcher = value
      // Data already requested came from the previous fetcher; start over rather than guess what to refetch.
      if (this.#instance) {
        this.#instance.destroy()
        this.#start()
      }
    }

    /** The corrected options as the widget uses them. */
    get options(): Options {
      return this.#resolve().options
    }

    get optionErrors(): string[] {
      return this.#errors
    }

    connectedCallback() {
      // A property set on the element before its definition loaded sits on the instance and hides the accessor.
      for (const name of ['config', 'fetcher'] as const) {
        if (Object.prototype.hasOwnProperty.call(this, name)) {
          const value = (this as unknown as Record<string, unknown>)[name]
          delete (this as unknown as Record<string, unknown>)[name]
          ;(this as unknown as Record<string, unknown>)[name] = value
        }
      }
      this.#start()
    }

    #start() {
      const root = this.shadowRoot ?? this.attachShadow({ mode: 'open' })
      root.replaceChildren()
      applyStyles(root, spec)
      this.#instance = spec.mount({
        root,
        host: this,
        options: () => this.#resolve().options,
        fetcher: () => this.fetcher,
        lang: () => resolveLanguage(this.getAttribute('lang')),
        emit: (name, detail) =>
          this.dispatchEvent(
            new CustomEvent(`odh-widget-${name}`, {
              detail,
              bubbles: true,
              composed: true,
            }),
          ),
      })
      this.#instance.update(this.#resolve().options)
    }

    disconnectedCallback() {
      this.#instance?.destroy()
      this.#instance = undefined
    }

    attributeChangedCallback(
      name: string,
      oldValue: string | null,
      newValue: string | null,
    ) {
      if (oldValue === newValue) return
      if (name === 'lang') {
        // Text is built once per mount, so a new language starts the widget over.
        if (
          this.#instance &&
          resolveLanguage(oldValue) !== resolveLanguage(newValue)
        ) {
          this.#instance.destroy()
          this.#start()
        }
        return
      }
      this.#refresh()
    }

    #resolve() {
      const fromAttributes: Options = {}
      for (const [attr, name] of attrFor) {
        const schema = spec.schema.properties[name]
        if (!schema || !this.hasAttribute(attr)) continue
        fromAttributes[name] = parseAttribute(schema, this.getAttribute(attr))
      }
      const json = this.getAttribute('config')
      let fromJson: Options = {}
      const jsonErrors: string[] = []
      if (json) {
        try {
          fromJson = JSON.parse(json) as Options
        } catch {
          jsonErrors.push('config is not valid JSON')
        }
      }
      const result = normalizeOptions(spec.schema, {
        ...fromAttributes,
        ...fromJson,
        ...this.#config,
      })
      this.#errors = [...jsonErrors, ...result.errors]
      return result
    }

    #refresh() {
      this.#instance?.update(this.#resolve().options)
    }
  }

  customElements.define(tag, WidgetElement)
}
