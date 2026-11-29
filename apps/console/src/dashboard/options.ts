import type { OptionSchema, Options } from '@opendatahub/widgets/core'
import { normalizeOptions } from '@opendatahub/widgets/core'
import type { WidgetManifest } from './types.ts'

/** Removes the options only an embedder may set, at every depth; a link or a document must never reach an address or a style URL. */
export function withoutHidden(schema: OptionSchema, value: unknown): unknown {
  if (
    schema.type === 'object' &&
    value &&
    typeof value === 'object' &&
    !Array.isArray(value)
  ) {
    const source = value as Record<string, unknown>
    const out: Record<string, unknown> = {}
    for (const [key, child] of Object.entries(schema.properties ?? {})) {
      if (child['x-hidden'] || !(key in source)) continue
      out[key] = withoutHidden(child, source[key])
    }
    return out
  }
  if (schema.type === 'array' && Array.isArray(value) && schema.items) {
    return value.map((entry) => withoutHidden(schema.items!, entry))
  }
  return value
}

/** The options a person can set, corrected against the widget's schema: what is stored and what a pin carries. */
export function storedOptions(manifest: WidgetManifest, input: unknown) {
  const visible = withoutHidden(manifest.options, input)
  const { options, errors } = normalizeOptions(manifest.options, visible)
  return {
    options: withoutHidden(manifest.options, options) as Options,
    errors,
  }
}
