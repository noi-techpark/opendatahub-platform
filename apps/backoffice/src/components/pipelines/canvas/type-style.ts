import type { MessageKey } from '@opendatahub/i18n'
import type { ValueType } from '../../../flowdoc/index.ts'
import type { Translate } from '../bindings/binding-text.ts'

export type SocketKind =
  'file' | 'list' | 'object' | 'string' | 'number' | 'boolean' | 'order'

// Integers and numbers share a socket: the engine accepts an integer where a number is wanted.
export function socketKind(type: ValueType | undefined): SocketKind {
  if (type === 'integer') return 'number'
  return type ?? 'object'
}

const kindKeys: Record<SocketKind, MessageKey> = {
  file: 'backoffice.pipelines.canvas.kind.file',
  list: 'backoffice.pipelines.canvas.kind.list',
  object: 'backoffice.pipelines.canvas.kind.object',
  string: 'backoffice.pipelines.canvas.kind.string',
  number: 'backoffice.pipelines.canvas.kind.number',
  boolean: 'backoffice.pipelines.canvas.kind.boolean',
  order: 'backoffice.pipelines.canvas.kind.order',
}

export function typeWords(t: Translate, type: ValueType | undefined): string {
  return t(kindKeys[socketKind(type)])
}

// Categorical chart slots of the design system, one per kind of value.
const typeToken: Record<SocketKind, string> = {
  file: '--color-chart-8',
  list: '--color-chart-6',
  object: '--color-chart-7',
  string: '--color-chart-3',
  number: '--color-chart-4',
  boolean: '--color-chart-5',
  order: '--color-line-strong',
}

// Colour is never the only cue: every kind has its own shape (24 x 24 viewbox).
export const glyphShapes: Record<SocketKind, string> = {
  file: 'M5 5h14v14H5Z',
  list: 'M12 3 21 12 12 21 3 12Z',
  object: 'M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9Z',
  string: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z',
  number: 'M12 4 21 19H3Z',
  boolean: 'M7 6h10a6 6 0 0 1 0 12H7A6 6 0 0 1 7 6Z',
  order: 'M6 4l13 8-13 8Z',
}

export function typeColor(type: ValueType | undefined): string {
  return `rgb(var(${typeToken[socketKind(type)]}))`
}
