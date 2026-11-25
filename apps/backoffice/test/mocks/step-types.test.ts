import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { mockStepTypes } from './step-types.ts'

// Vitest runs from the frontend directory.
const registryPath = resolve(
  process.cwd(),
  '../backend/internal/engine/steptypes/steptypes.json',
)

type Port = Record<string, unknown>
type Registered = {
  uses: string
  title: string
  summary: string
  category: string
  description: string
  inputs: Record<string, Port>
  outputs: Record<string, Port>
}

const registry: Registered[] = JSON.parse(readFileSync(registryPath, 'utf8'))

describe('the mocked step types', () => {
  it('describe themselves for people', () => {
    for (const type of mockStepTypes) {
      expect(type.title, type.uses).toBeTruthy()
      expect(type.summary, type.uses).toBeTruthy()
      expect(type.category, type.uses).toBeTruthy()
      for (const ports of [type.inputs, type.outputs]) {
        for (const [name, port] of Object.entries(ports)) {
          expect(port.label, `${type.uses} ${name}`).toBeTruthy()
          expect(port.help, `${type.uses} ${name}`).toBeTruthy()
        }
      }
    }
  })

  it('match the registry for every type and port it also has', () => {
    const real = new Map(registry.map((type) => [type.uses, type]))
    let compared = 0
    for (const type of mockStepTypes) {
      const registered = real.get(type.uses)
      if (!registered || type.uses === 'catalog.enhancement') continue
      compared += 1
      expect(type.title).toBe(registered.title)
      expect(type.summary).toBe(registered.summary)
      expect(type.category).toBe(registered.category)
      expect(type.description).toBe(registered.description)
      const sides = [
        ['inputs', type.inputs, registered.inputs],
        ['outputs', type.outputs, registered.outputs],
      ] as const
      for (const [side, mocked, actual] of sides) {
        for (const [name, port] of Object.entries(mocked)) {
          if (!(name in actual)) continue
          expect(port, `${type.uses} ${side} ${name}`).toEqual(actual[name])
        }
      }
    }
    expect(compared).toBeGreaterThan(3)
  })
})
