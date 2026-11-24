import type { ValueType } from '../../../flowdoc/index.ts'
import type { Issue } from './messages.ts'

const K = 'backoffice.pipelines.forms.literal'

export type LiteralType = ValueType | 'any'

export type Parsed = { ok: true; value: unknown } | { ok: false; issue: Issue }

export const LIST_EXAMPLE = '["a", "b"]'
export const OBJECT_EXAMPLE = '{"key": "value"}'

function isObject(value: unknown): boolean {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const integerText = /^-?\d+$/
const numberText = /^-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/

type JsonKind = 'jsonText' | 'jsonList' | 'jsonObject' | 'jsonListOrObject'

function parseJson(text: string, kind: JsonKind): Parsed {
  try {
    return { ok: true, value: JSON.parse(text) }
  } catch {
    return { ok: false, issue: { key: `${K}.${kind}` } }
  }
}

function infer(text: string): Parsed {
  if (text.startsWith('"') && text.endsWith('"') && text.length >= 2) {
    return parseJson(text, 'jsonText')
  }
  if (text === 'true' || text === 'false') {
    return { ok: true, value: text === 'true' }
  }
  if (numberText.test(text)) {
    return { ok: true, value: Number(text) }
  }
  if (text.startsWith('[') || text.startsWith('{')) {
    return parseJson(text, 'jsonListOrObject')
  }
  return { ok: true, value: text }
}

// What the author typed as a value of the type. Empty text is no value at all (`undefined`).
export function parseLiteral(text: string, type: LiteralType): Parsed {
  const trimmed = text.trim()
  if (trimmed === '' && type !== 'string') {
    return { ok: true, value: undefined }
  }
  switch (type) {
    case 'string':
      return { ok: true, value: text === '' ? undefined : text }
    case 'integer':
      return integerText.test(trimmed)
        ? { ok: true, value: Number(trimmed) }
        : { ok: false, issue: { key: `${K}.wholeNumber` } }
    case 'number':
      return numberText.test(trimmed)
        ? { ok: true, value: Number(trimmed) }
        : { ok: false, issue: { key: `${K}.number` } }
    case 'boolean':
      return trimmed === 'true' || trimmed === 'false'
        ? { ok: true, value: trimmed === 'true' }
        : { ok: false, issue: { key: `${K}.boolean` } }
    case 'list': {
      const parsed = parseJson(trimmed, 'jsonList')
      return parsed.ok && !Array.isArray(parsed.value)
        ? {
            ok: false,
            issue: { key: `${K}.list`, values: { example: LIST_EXAMPLE } },
          }
        : parsed
    }
    case 'object': {
      const parsed = parseJson(trimmed, 'jsonObject')
      if (parsed.ok && !isObject(parsed.value)) {
        return {
          ok: false,
          issue: { key: `${K}.object`, values: { example: OBJECT_EXAMPLE } },
        }
      }
      return parsed
    }
    case 'file':
      return { ok: false, issue: { key: `${K}.file` } }
    default:
      return infer(trimmed)
  }
}

// The text a value is edited as; the inverse of `parseLiteral`.
export function literalText(value: unknown, type: LiteralType): string {
  if (value === undefined || value === null) {
    return ''
  }
  if (typeof value === 'string') {
    if (type === 'any') {
      const parsed = infer(value.trim())
      return parsed.ok && parsed.value === value ? value : JSON.stringify(value)
    }
    return value
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  return JSON.stringify(value, null, type === 'any' ? undefined : 2)
}
