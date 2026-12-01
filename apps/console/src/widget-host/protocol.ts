/**
 * The messages between the console and the widget host page, which runs one store widget in a
 * sandboxed frame (docs/adr/0001). Types only: the host is built as a file of its own that imports
 * nothing of the console at run time, so each side writes the literals and the types check them.
 */

/** Attribute values for the element; `null` removes one. */
export type Attributes = Record<string, string | null>

export interface HostScript {
  url: string
  integrity: string
  module: boolean
}

/** Console to frame. */
export type ConsoleMessage =
  | {
      source: 'opendatahub-console'
      type: 'mount'
      tag: string
      scripts: HostScript[]
      attributes: Attributes
      lang: string
    }
  | {
      source: 'opendatahub-console'
      type: 'attributes'
      attributes: Attributes
      lang: string
    }

/** Frame to console. */
export type HostMessage =
  | { source: 'opendatahub-widget-host'; type: 'ready' }
  | { source: 'opendatahub-widget-host'; type: 'mounted' }
  | {
      source: 'opendatahub-widget-host'
      type: 'error'
      reason: 'load' | 'undefined'
    }
  | { source: 'opendatahub-widget-host'; type: 'size'; height: number }
  | { source: 'opendatahub-widget-host'; type: 'open'; url: string }
