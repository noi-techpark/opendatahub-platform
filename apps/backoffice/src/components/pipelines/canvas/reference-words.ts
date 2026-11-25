import type { MessageKey } from '@opendatahub/i18n'
import { exactRef, refPath } from '../../../flowdoc/index.ts'
import type { Translate } from '../bindings/binding-text.ts'
import { humanName } from '../words.ts'

const roots: Record<string, MessageKey> = {
  distribution: 'backoffice.pipelines.canvas.source.distribution',
  dataset: 'backoffice.pipelines.canvas.source.dataset',
  params: 'backoffice.pipelines.canvas.source.settings',
  run: 'backoffice.pipelines.canvas.source.run',
}

// Where a value comes from, as a sentence fragment: "from distribution · access URL".
export function sourceWords(t: Translate, reference: string): string {
  const ref = exactRef(reference)
  if (!ref) return reference
  const parts = refPath(ref).split('.')
  const root = roots[parts[0]!]
  if (parts[0] === 'steps' && parts[2] === 'outputs' && parts.length >= 4) {
    return t('backoffice.pipelines.canvas.source.line', {
      source: parts[1],
      name: parts.slice(3).join('.'),
    })
  }
  if (root && parts.length > 1) {
    const rest = parts.slice(1)
    return t('backoffice.pipelines.canvas.source.line', {
      source: t(root),
      name:
        parts[0] === 'params'
          ? rest.join('.')
          : rest.map((part) => humanName(part)).join(' '),
    })
  }
  return t('backoffice.pipelines.canvas.source.line', {
    source: t('backoffice.pipelines.canvas.source.item'),
    name: refPath(ref),
  })
}
