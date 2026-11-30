import { describe, expect, it } from 'vitest'
import { locales } from './locales.ts'
import { messages, type MessageKey } from './messages.ts'
import { messageTemplate } from './template.ts'

function flatten(tree: unknown, prefix = ''): Map<string, string> {
  const out = new Map<string, string>()
  for (const [key, value] of Object.entries(tree as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') out.set(path, value)
    else for (const [k, v] of flatten(value, path)) out.set(k, v)
  }
  return out
}

describe('messageTemplate', () => {
  it.each([
    ['en', 'discovery.map.view.zoomToLayers', 'Zoom in to see {layers}'],
    [
      'it',
      'discovery.map.view.zoomToLayers',
      'Ingrandisci per vedere {layers}',
    ],
    [
      'de',
      'discovery.map.view.zoomToLayers',
      'Zoomen Sie hinein, um {layers} zu sehen',
    ],
    ['it', 'discovery.map.view.inView', '{shown} di {total} luoghi in vista'],
    ['de', 'discovery.map.view.cluster', '{count} Orte'],
  ] as const)('keeps the placeholders of %s %s', (locale, key, text) => {
    expect(messageTemplate(locale, key as MessageKey)).toBe(text)
  })

  it('returns every message of every locale as written', () => {
    for (const locale of locales) {
      for (const [key, text] of flatten(messages[locale])) {
        expect(messageTemplate(locale, key as MessageKey)).toBe(text)
      }
    }
  })

  it('has one form per message: plural forms are separate keys, never a pipe list', () => {
    for (const locale of locales) {
      const piped = [...flatten(messages[locale])]
        .filter(([, text]) => text.includes('|'))
        .map(([key]) => key)
      expect(piped).toEqual([])
    }
  })

  it('throws for a key that is not a message', () => {
    expect(() => messageTemplate('en', 'common.nope' as MessageKey)).toThrow(
      'No message: common.nope',
    )
  })
})
