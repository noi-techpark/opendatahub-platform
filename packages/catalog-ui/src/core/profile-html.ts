import { isProfileUrl } from './profile-url.ts'

/**
 * The allowlist of a provider's profile HTML, the same as the catalog's (ADR 0049, `profile.go` of
 * metadata-api): these tags with these attributes, and nothing else. The catalog refuses anything
 * outside it on write; a client sanitises again before rendering, so a profile is never trusted as
 * it arrives.
 */
const allowedTags: Record<
  string,
  Record<string, (value: string) => boolean>
> = {
  p: {},
  br: {},
  strong: {},
  em: {},
  b: {},
  i: {},
  u: {},
  a: { href: (value) => isProfileUrl(value, ['https', 'mailto']) },
  ul: {},
  ol: {},
  li: {},
  h2: {},
  h3: {},
  h4: {},
  blockquote: {},
  hr: {},
}

/** The tags a profile may use, in the allowlist's order. */
export const profileTags = Object.keys(allowedTags)

/** Attributes every kept element of a tag gets, whatever the profile says: a link sends no referrer to the provider's hosts. */
const addedAttributes: Record<string, Record<string, string>> = {
  a: { rel: 'noreferrer' },
}

const isAllowedTag = (tag: string) => Object.hasOwn(allowedTags, tag)

/** Something the allowlist refuses, as the catalog would on write. */
export type ProfileRefusal =
  | { kind: 'tag'; tag: string }
  | { kind: 'attribute'; tag: string; attribute: string }
  | { kind: 'comment' }
  | { kind: 'doctype' }
  /** A tag cut off by the end of the text. */
  | { kind: 'unterminated' }

export interface SanitizedProfile {
  /** The allowed part, built afresh in the target document; nothing of the input is carried over. */
  fragment: DocumentFragment
  /** What the catalog would refuse, each once, in the order it was met. */
  refused: ProfileRefusal[]
}

type Refusals = Map<string, ProfileRefusal>

/**
 * Keeps what the allowlist admits. The input is parsed in an inert template of a separate document,
 * so nothing in it loads or runs, and every kept node is created anew in `target`, so no attribute
 * the allowlist does not name can travel along. A refused tag is left out with its content.
 *
 * The HTML parser repairs what the catalog's tokenizer refuses (a stray end tag, a tag cut off at
 * the end), so the text itself is scanned for those too.
 */
export function sanitizeProfile(
  html: string,
  target: Document = document,
): SanitizedProfile {
  const refused: Refusals = new Map()
  scanTokens(html, refused)
  const inert = target.implementation.createHTMLDocument('')
  const template = inert.createElement('template')
  template.innerHTML = html
  const fragment = target.createDocumentFragment()
  copyChildren(template.content, fragment, target, refused)
  return { fragment, refused: [...refused.values()] }
}

const refuse = (refused: Refusals, refusal: ProfileRefusal) => {
  const key = JSON.stringify(refusal)
  if (!refused.has(key)) refused.set(key, refusal)
}

/**
 * The tag names, comments, doctypes and a cut-off tag as a tokenizer meets them in the text. Text of
 * a refused raw-text element (`script`, `style`) may look like markup; that element is refused anyway.
 */
function scanTokens(html: string, refused: Refusals) {
  const token = /<(!--|!doctype\b|\/?[A-Za-z][^\s/>]*)/gi
  let lastEnd = 0
  for (const match of html.matchAll(token)) {
    if (match.index < lastEnd) continue
    const opener = match[1]!
    const close = html.indexOf(
      opener === '!--' ? '-->' : '>',
      match.index + match[0].length,
    )
    if (close < 0) {
      refuse(refused, { kind: 'unterminated' })
      return
    }
    lastEnd = close + 1
    if (opener === '!--') refuse(refused, { kind: 'comment' })
    else if (opener.toLowerCase() === '!doctype') {
      refuse(refused, { kind: 'doctype' })
    } else {
      const tag = opener.replace(/^\//, '').toLowerCase()
      if (!isAllowedTag(tag)) refuse(refused, { kind: 'tag', tag })
    }
  }
}

function copyChildren(
  from: Node,
  to: Node,
  target: Document,
  refused: Refusals,
) {
  for (const node of Array.from(from.childNodes)) {
    const copy = copyNode(node, target, refused)
    if (copy) to.appendChild(copy)
  }
}

function copyNode(
  node: Node,
  target: Document,
  refused: Refusals,
): Node | undefined {
  if (node.nodeType === node.TEXT_NODE) {
    return target.createTextNode(node.textContent ?? '')
  }
  if (node.nodeType === node.COMMENT_NODE) {
    refuse(refused, { kind: 'comment' })
    return undefined
  }
  if (node.nodeType !== node.ELEMENT_NODE) return undefined
  const source = node as Element
  const tag = source.localName
  // An element of SVG or MathML may share a name with an HTML one; only HTML is allowed.
  if (
    source.namespaceURI !== 'http://www.w3.org/1999/xhtml' ||
    !isAllowedTag(tag)
  ) {
    refuse(refused, { kind: 'tag', tag })
    return undefined
  }
  const attributes = allowedTags[tag]!
  const element = target.createElement(tag)
  for (const { name, value, namespaceURI } of Array.from(source.attributes)) {
    if (
      namespaceURI === null &&
      Object.hasOwn(attributes, name) &&
      attributes[name]!(value)
    ) {
      element.setAttribute(name, value)
    } else refuse(refused, { kind: 'attribute', tag, attribute: name })
  }
  for (const [name, value] of Object.entries(addedAttributes[tag] ?? {})) {
    element.setAttribute(name, value)
  }
  copyChildren(source, element, target, refused)
  return element
}
