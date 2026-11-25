import { EditorView } from '@codemirror/view'
import type { Extension } from '@codemirror/state'

/**
 * CodeMirror adds its styles as `<style>` elements, which the image's Content-Security-Policy
 * allows only with the nonce its nginx writes into `<meta name="csp-nonce">` per response. Without
 * the meta (the dev server) the editor needs no nonce.
 */
export function styleNonce(
  root: Pick<Document, 'querySelector'> = document,
): Extension {
  const meta = root.querySelector<HTMLMetaElement>('meta[name="csp-nonce"]')
  const nonce = meta?.content
  return nonce ? EditorView.cspNonce.of(nonce) : []
}
