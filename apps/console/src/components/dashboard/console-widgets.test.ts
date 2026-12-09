import { describe, expect, it } from 'vitest'
import { hasOptions, manifests } from '../../dashboard/manifests.ts'
import { consoleWidgets } from './console-widgets.ts'

const drawnByConsole = manifests.flatMap((manifest) =>
  manifest.source === 'console' ? [manifest] : [],
)

describe('the console widgets', () => {
  it('have a component each, and every component has a manifest', () => {
    expect(Object.keys(consoleWidgets).sort()).toEqual(
      drawnByConsole.map((manifest) => manifest.id).sort(),
    )
  })

  it('are given their options exactly when they have any to configure', () => {
    for (const manifest of drawnByConsole) {
      expect(
        !!consoleWidgets[manifest.id]?.options,
        `${manifest.id} takes options`,
      ).toBe(hasOptions(manifest))
    }
  })
})
