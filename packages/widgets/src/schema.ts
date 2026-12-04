// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

/** The subset of JSON Schema the widgets use for their options; the dashboard builds its options form from it. */
export interface OptionSchema {
  type?: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object'
  title?: string
  description?: string
  default?: unknown
  enum?: string[]
  /** Labels for `enum`, in the same order. */
  'x-enum-labels'?: string[]
  minimum?: number
  maximum?: number
  maxLength?: number
  maxItems?: number
  items?: OptionSchema
  properties?: Record<string, OptionSchema>
  required?: string[]
  /** Not offered in the options form: set by embedders only (test hosts, other environments). */
  'x-hidden'?: boolean
  /** Set by a pin from another tool: stored with the widget and drawn, but not offered in the options form. */
  'x-pinned'?: boolean
  /** Not offered while the option of this name has a value: what a pin sets there takes the place of this one. */
  'x-replaced-by'?: string
  /** Not needed to make the widget work: the add rail and the Configure panel offer it under Advanced. */
  'x-advanced'?: boolean
  /** The tool a pin comes from owns this option: the rail shows it as a fact and does not edit it. */
  'x-pin-fixed'?: boolean
  /** Hint for the form: which specialised control edits the value. */
  'x-control'?: 'collections' | 'stations' | 'textarea' | 'changelog-subjects'
}

export interface WidgetSchema extends OptionSchema {
  type: 'object'
  properties: Record<string, OptionSchema>
}

export type Options = Record<string, unknown>

export interface NormalizeResult {
  options: Options
  errors: string[]
}

const camel = (kebab: string) =>
  kebab.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
export const kebab = (name: string) =>
  name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
export { camel }

function defaultOf(schema: OptionSchema): unknown {
  if (schema.default !== undefined) return structuredClone(schema.default)
  switch (schema.type) {
    case 'array':
      return []
    case 'boolean':
      return false
    case 'string':
      return ''
    default:
      return undefined
  }
}

function coerce(
  schema: OptionSchema,
  value: unknown,
  path: string,
  errors: string[],
): unknown {
  if (value === undefined || value === null) return defaultOf(schema)
  switch (schema.type) {
    case 'string': {
      if (typeof value !== 'string') break
      if (schema.maxLength !== undefined && value.length > schema.maxLength) {
        errors.push(`${path} is longer than ${schema.maxLength} characters`)
        return value.slice(0, schema.maxLength)
      }
      if (schema.enum && !schema.enum.includes(value)) {
        errors.push(`${path} must be one of ${schema.enum.join(', ')}`)
        return defaultOf(schema)
      }
      return value
    }
    case 'number':
    case 'integer': {
      const n = typeof value === 'number' ? value : Number(value)
      if (!Number.isFinite(n)) break
      const clamped = Math.max(
        schema.minimum ?? -Infinity,
        Math.min(schema.maximum ?? Infinity, n),
      )
      if (clamped !== n)
        errors.push(
          `${path} must be between ${schema.minimum ?? '-∞'} and ${schema.maximum ?? '∞'}`,
        )
      return schema.type === 'integer' ? Math.round(clamped) : clamped
    }
    case 'boolean':
      if (typeof value === 'boolean') return value
      if (value === 'true' || value === '') return true
      if (value === 'false') return false
      break
    case 'array': {
      if (!Array.isArray(value)) break
      const max = schema.maxItems ?? Infinity
      if (value.length > max)
        errors.push(`${path} has more than ${max} entries`)
      const items = schema.items ?? {}
      return value
        .slice(0, max)
        .map((entry, index) =>
          coerce(items, entry, `${path}[${index}]`, errors),
        )
    }
    case 'object': {
      if (typeof value !== 'object' || Array.isArray(value)) break
      const out: Options = {}
      const source = value as Options
      for (const [key, child] of Object.entries(schema.properties ?? {})) {
        out[key] = coerce(child, source[key], `${path}.${key}`, errors)
        if (
          schema.required?.includes(key) &&
          (out[key] === '' || out[key] === undefined)
        )
          errors.push(`${path}.${key} is required`)
      }
      return out
    }
    default:
      return value
  }
  errors.push(`${path} has the wrong type`)
  return defaultOf(schema)
}

/**
 * Fills defaults, clamps numbers, drops unknown keys and replaces values of the wrong type with the default.
 * Never throws: a widget renders whatever remains, and `errors` tells the caller what was corrected.
 */
export function normalizeOptions(
  schema: WidgetSchema,
  input: unknown,
): NormalizeResult {
  const errors: string[] = []
  const source =
    typeof input === 'object' && input !== null && !Array.isArray(input)
      ? input
      : {}
  const options = coerce(schema, source, 'options', errors) as Options
  return { options, errors }
}

/** Reads an HTML attribute the way the schema says: numbers, booleans, comma lists and JSON. */
export function parseAttribute(
  schema: OptionSchema,
  raw: string | null,
): unknown {
  if (raw === null) return undefined
  switch (schema.type) {
    case 'number':
    case 'integer':
      return raw === '' ? undefined : Number(raw)
    case 'boolean':
      return raw !== 'false'
    case 'array':
      if (raw.trim().startsWith('[')) return safeJson(raw)
      return raw === '' ? [] : raw.split(',').map((part) => part.trim())
    case 'object':
      return safeJson(raw)
    default:
      return raw
  }
}

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw)
  } catch {
    return undefined
  }
}
