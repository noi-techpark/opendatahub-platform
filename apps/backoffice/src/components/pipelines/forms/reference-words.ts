import type { MessageKey } from '@opendatahub/i18n'
import { exactRef, refPath } from '../../../flowdoc/index.ts'
import { humanName } from '../words.ts'
import type { Translate } from './messages.ts'

const SOURCES = {
  distribution: 'backoffice.pipelines.forms.source.distribution',
  dataset: 'backoffice.pipelines.forms.source.dataset',
  params: 'backoffice.pipelines.forms.source.params',
  run: 'backoffice.pipelines.forms.source.run',
} as const satisfies Record<string, MessageKey>

export interface ReferenceWords {
  source: string
  name: string
}

// A reference path as people read it: `fetch › snapshot`, `distribution › access URL`.
export function referenceWords(path: string, t: Translate): ReferenceWords {
  const parts = path.split('.')
  if (parts[0] === 'steps' && parts[2] === 'outputs' && parts.length >= 4) {
    return { source: parts[1]!, name: parts.slice(3).join('.') }
  }
  const root = parts[0] as keyof typeof SOURCES
  if (SOURCES[root] && parts.length > 1) {
    const rest = parts.slice(1)
    const name =
      root === 'params'
        ? rest.join('.')
        : rest.map((part) => humanName(part)).join(' ')
    return { source: t(SOURCES[root]), name }
  }
  return {
    source: t('backoffice.pipelines.forms.source.item'),
    name: path,
  }
}

export function chipText(path: string, t: Translate): string {
  const words = referenceWords(path, t)
  return `${words.source} › ${words.name}`
}

// What an input takes when nothing is set: "from distribution · access URL".
export function defaultWords(reference: string, t: Translate): string {
  const ref = exactRef(reference)
  if (!ref) return reference
  const words = referenceWords(refPath(ref), t)
  return t('backoffice.pipelines.forms.defaultFrom', {
    source: words.source,
    name: words.name,
  })
}

const CATEGORIES = {
  fetch: 'backoffice.pipelines.forms.category.fetch',
  read: 'backoffice.pipelines.forms.category.read',
  query: 'backoffice.pipelines.forms.category.query',
  script: 'backoffice.pipelines.forms.category.script',
  layers: 'backoffice.pipelines.forms.category.layers',
  write: 'backoffice.pipelines.forms.category.write',
} as const satisfies Record<string, MessageKey>

export const categoryOrder = Object.keys(CATEGORIES)

export function categoryLabel(category: string, t: Translate): string {
  return category in CATEGORIES
    ? t(CATEGORIES[category as keyof typeof CATEGORIES])
    : category
}
