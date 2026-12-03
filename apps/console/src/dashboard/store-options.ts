import { normalizeOptions } from '@opendatahub/widgets/core'
import type {
  OptionSchema,
  Options,
  WidgetSchema,
} from '@opendatahub/widgets/core'
import type { NormalisedOptions } from './types.ts'
import { isObject, isWidgetAttribute } from './untrusted.ts'

/** Options a store widget may have: the store's list is the publisher's, so it is bounded here. */
export const MAX_STORE_OPTIONS = 30
const MAX_TEXT = 2000

const strings = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : []

function schemaOf(type: unknown, settings: Record<string, unknown>) {
  const given = settings.default
  switch (type) {
    case 'text':
    case 'textarea':
      return {
        type: 'string',
        maxLength: MAX_TEXT,
        ...(type === 'textarea' ? { 'x-control': 'textarea' } : {}),
        ...(typeof given === 'string' ? { default: given } : {}),
      } satisfies OptionSchema
    case 'number':
      return {
        type: 'number',
        ...(typeof settings.min === 'number' ? { minimum: settings.min } : {}),
        ...(typeof settings.max === 'number' ? { maximum: settings.max } : {}),
        ...(typeof given === 'number' ? { default: given } : {}),
      } satisfies OptionSchema
    case 'bool':
    case 'null':
      return {
        type: 'boolean',
        ...(typeof given === 'boolean' ? { default: given } : {}),
      } satisfies OptionSchema
    case 'select': {
      const values = strings(settings.values)
      if (values.length === 0) return undefined
      return {
        type: 'string',
        enum: values,
        default: values.includes(String(given)) ? String(given) : values[0],
      } satisfies OptionSchema
    }
    case 'multiselect': {
      const values = strings(settings.values)
      if (values.length === 0) return undefined
      return {
        type: 'array',
        items: { type: 'string', enum: values },
        maxItems: values.length,
        default: values.includes(String(given)) ? [String(given)] : [],
      } satisfies OptionSchema
    }
    default:
      // `object` options have no form here; the component keeps its own default.
      return undefined
  }
}

/** How a value reaches the element as an attribute, after the store's own embed code. */
export type StoreOptionKind = 'text' | 'list' | 'bool' | 'flag'

const kindOf: Record<string, StoreOptionKind> = {
  text: 'text',
  textarea: 'text',
  number: 'text',
  select: 'text',
  multiselect: 'list',
  bool: 'bool',
  null: 'flag',
}

export interface StoreOptionList {
  schema: WidgetSchema
  kinds: Record<string, StoreOptionKind>
}

/**
 * The options form of a store component, from the option list of its `wcs-manifest.json` as the
 * store's descriptor serves it (`key`, `type`, `label`, `required`, `options`). Entries the console
 * cannot offer (an unknown type, an object, an unsafe key) are left out.
 */
export function storeOptionList(list: unknown): StoreOptionList {
  const properties: Record<string, OptionSchema> = {}
  const kinds: Record<string, StoreOptionKind> = {}
  const required: string[] = []
  for (const entry of Array.isArray(list) ? list : []) {
    if (Object.keys(properties).length >= MAX_STORE_OPTIONS) break
    if (!isObject(entry) || typeof entry.key !== 'string') continue
    // Option keys become attributes of the element in the frame.
    if (!isWidgetAttribute(entry.key) || Object.hasOwn(properties, entry.key)) {
      continue
    }
    const settings = isObject(entry.options) ? entry.options : {}
    const schema = schemaOf(entry.type, settings)
    if (!schema) continue
    const label = typeof entry.label === 'string' ? entry.label.trim() : ''
    // What the publisher marks required is what the widget cannot do without; the rest is Advanced.
    const needed = entry.required === true
    properties[entry.key] = {
      ...schema,
      title: label || entry.key,
      ...(needed ? {} : { 'x-advanced': true }),
    }
    kinds[entry.key] = kindOf[String(entry.type)]!
    if (needed) required.push(entry.key)
  }
  return {
    schema: {
      type: 'object',
      properties,
      ...(required.length > 0 ? { required } : {}),
    },
    kinds,
  }
}

/**
 * The options of an "Add to console" link, which the store writes as strings: a multiselect joined
 * by `,`, a boolean `"true"` or `"false"`, a switched-on null option `""`. Turned into the form's
 * values by the option list; what the list does not name is dropped.
 */
export function optionsFromLink(
  { schema, kinds }: StoreOptionList,
  raw: Record<string, unknown>,
): Options {
  const out: Options = {}
  for (const [key, property] of Object.entries(schema.properties)) {
    const value = raw[key]
    if (typeof value !== 'string') continue
    if (property.type === 'array') {
      out[key] = value.split(',').filter(Boolean)
    } else if (kinds[key] === 'flag') {
      out[key] = value !== 'false'
    } else {
      out[key] = value
    }
  }
  return out
}

/** The options as the person reads them: a name and what it is set to, a list joined with commas. */
export function describeOptions(options: Options): [string, string][] {
  return Object.entries(options).map(([key, value]) => [
    key,
    Array.isArray(value) ? value.join(', ') : String(value),
  ])
}

/** The element's attributes for the options: `null` removes one, as a switched-off flag is absent. */
export function attributesOf(
  { schema, kinds }: StoreOptionList,
  options: Options,
): Record<string, string | null> {
  const out: Record<string, string | null> = {}
  for (const key of Object.keys(schema.properties)) {
    const value = Object.hasOwn(options, key) ? options[key] : undefined
    switch (kinds[key]) {
      case 'flag':
        out[key] = value === true ? '' : null
        break
      case 'bool':
        out[key] = value === true ? 'true' : 'false'
        break
      case 'list':
        out[key] = Array.isArray(value) ? value.map(String).join(',') : ''
        break
      default:
        out[key] = value === undefined || value === null ? null : String(value)
    }
  }
  return out
}

const plain = (value: unknown): boolean =>
  typeof value === 'string' ||
  typeof value === 'boolean' ||
  (typeof value === 'number' && Number.isFinite(value))

/**
 * What a document or a link may hold for a store widget before its option list is known: flat
 * values under attribute-safe keys, strings bounded. They are checked against the list when drawn.
 */
export function keptOptions(input: unknown): Options {
  if (!isObject(input)) return {}
  const out: Options = {}
  for (const [key, value] of Object.entries(input)) {
    if (Object.keys(out).length >= MAX_STORE_OPTIONS) break
    if (!isWidgetAttribute(key)) continue
    if (plain(value)) {
      out[key] = typeof value === 'string' ? value.slice(0, MAX_TEXT) : value
    } else if (Array.isArray(value) && value.every(plain)) {
      out[key] = value.slice(0, MAX_STORE_OPTIONS)
    }
  }
  return out
}

/**
 * The options of a store widget: checked against its option list when the form has it, and kept
 * as `keptOptions` holds them before the list is known, when they come from a document.
 */
export function storeOptions(
  input: unknown,
  schema?: WidgetSchema,
): NormalisedOptions {
  return {
    options: keptOptions(
      schema ? normalizeOptions(schema, input).options : input,
    ),
    errors: [],
  }
}
