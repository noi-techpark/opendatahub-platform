import { locales, messages } from '@opendatahub/i18n'
import { describe, expect, it } from 'vitest'
import { getDataPlan, planTextIds, type PlanText } from './index.ts'
import { cases } from '../../../test/snippet-cases.ts'

function lookup(tree: unknown, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>(
      (node, key) => (node as Record<string, unknown> | undefined)?.[key],
      tree,
    )
}

function flatten(tree: unknown, prefix = ''): string[] {
  return Object.entries(tree as Record<string, unknown>).flatMap(
    ([key, value]) =>
      typeof value === 'string'
        ? [`${prefix}${key}`]
        : flatten(value, `${prefix}${key}.`),
  )
}

describe.each(locales)('the plan texts in %s', (locale) => {
  const plan = messages[locale].discovery.distribution.getData.plan

  it('has a message for every id the plans use', () => {
    const missing = planTextIds.filter(
      (id) => typeof lookup(plan, id) !== 'string',
    )
    expect(missing).toEqual([])
  })

  it('has no message that no plan uses', () => {
    const used = new Set<string>(planTextIds)
    expect(flatten(plan).filter((key) => !used.has(key))).toEqual([])
  })
})

describe('the values of a plan text', () => {
  const plan = messages.en.discovery.distribution.getData.plan

  it('are exactly the placeholders of its message', () => {
    for (const { distribution, service } of cases) {
      const built = getDataPlan(distribution, service)
      const texts: PlanText[] = [
        built.returns,
        ...built.notes,
        ...built.recipes.flatMap((recipe) => [recipe.title, recipe.summary]),
        ...built.facts.flatMap((fact) =>
          typeof fact.value === 'string' ? [] : [fact.value],
        ),
      ]
      for (const entry of texts) {
        const message = lookup(plan, entry.id) as string
        const placeholders = [...message.matchAll(/\{(\w+)\}/g)].map(
          (match) => match[1],
        )
        expect(Object.keys(entry.values ?? {}).sort()).toEqual(
          placeholders.sort(),
        )
      }
    }
  })
})
