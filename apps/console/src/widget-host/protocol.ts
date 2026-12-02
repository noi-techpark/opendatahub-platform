import type { PinnedScript } from '../dashboard/scripts.ts'

/**
 * The messages between the console and the widget host page, which runs one store widget in a
 * sandboxed frame (docs/adr/0001). The console sends a nonce with `mount`; every later message of
 * either side carries it, so a document the frame was navigated to cannot speak for the host.
 */

/** Attribute values for the element; `null` removes one. */
export type Attributes = Record<string, string | null>

export type HostScript = PinnedScript

/** Console to frame. */
export type ConsoleMessage =
  | {
      source: 'opendatahub-console'
      type: 'mount'
      nonce: string
      tag: string
      scripts: HostScript[]
      attributes: Attributes
      lang: string
    }
  | {
      source: 'opendatahub-console'
      type: 'attributes'
      nonce: string
      attributes: Attributes
      lang: string
    }

/** Frame to console; `ready` is the only one sent before the nonce is known. */
export type HostMessage =
  | { source: 'opendatahub-widget-host'; type: 'ready' }
  | {
      source: 'opendatahub-widget-host'
      type: 'error'
      nonce: string
      reason: 'load' | 'undefined'
    }
  | {
      source: 'opendatahub-widget-host'
      type: 'open'
      nonce: string
      url: string
    }

/** A nonce as the console makes it, `crypto.randomUUID()`; anything else is not one. */
export const noncePattern = /^[0-9a-f-]{36}$/
