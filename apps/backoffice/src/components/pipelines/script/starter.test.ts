import { describe, expect, it } from 'vitest'
import { english } from '../../../../test/english.ts'
import { SCRIPT_NAME, scriptNameProblem, starterScript } from './starter.ts'

describe('script names', () => {
  it.each(['content.geometry', 'gbfs.rules', 'a', 'content.tidy-up.v2'])(
    'accepts %s',
    (name) => {
      expect(SCRIPT_NAME.test(name)).toBe(true)
    },
  )

  it.each(['Content.geometry', 'content_geometry', 'content..x', '.x', 'a b'])(
    'refuses %s',
    (name) => {
      expect(scriptNameProblem(name, [], english)).toContain('lower-case')
    },
  )

  it('refuses a name that is taken', () => {
    expect(
      scriptNameProblem('content.geometry', ['content.geometry'], english),
    ).toContain('already exists')
    expect(
      scriptNameProblem('content.new', ['content.geometry'], english),
    ).toBe('')
  })
})

describe('starterScript', () => {
  it('is a step on the SDK that says what it takes and gives', () => {
    const source = starterScript('content.tidy-up')
    expect(source).toContain('from opendatahub_flow import step')
    expect(source).toContain('@step')
    expect(source).toContain('Inputs')
    expect(source).toContain('Outputs')
    expect(source).toContain('ctx.outputs.set("result"')
  })
})
