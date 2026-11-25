import { describe, expect, it } from 'vitest'
import { CompletionContext } from '@codemirror/autocomplete'
import { EditorState } from '@codemirror/state'
import { sdkCompletionSource, sdkMembers } from './sdk.ts'
import { english } from '../../../../test/english.ts'

const sdkCompletion = sdkCompletionSource(english)

function complete(text: string, explicit = false) {
  const pos = text.indexOf('|')
  const doc = text.replace('|', '')
  const state = EditorState.create({ doc })
  return sdkCompletion(new CompletionContext(state, pos, explicit))
}

const labels = (text: string, explicit = false) =>
  complete(text, explicit)?.options.map((option) => option.label)

describe('sdkCompletion', () => {
  it('offers the context members after ctx.', () => {
    const found = labels('def main(ctx):\n    ctx.|')
    expect(found).toEqual(
      expect.arrayContaining([
        'inputs',
        'params',
        'outputs',
        'log',
        'metrics',
        'span',
        'progress',
        'target',
        'run',
      ]),
    )
  })

  it('offers the members of the part of ctx named before the dot', () => {
    expect(labels('    ctx.log.|')).toEqual(['debug', 'info', 'warn', 'error'])
    expect(labels('    ctx.metrics.|')).toEqual(
      expect.arrayContaining(['count', 'gauge', 'as_output']),
    )
    expect(labels('    ctx.outputs.|')).toEqual(
      expect.arrayContaining(['set', 'file']),
    )
    expect(labels('    ctx.inputs.|')).toEqual(
      expect.arrayContaining(['get', 'str', 'int', 'file', 'open']),
    )
    expect(labels('    ctx.run.|')).toContain('dry_run')
    expect(labels('    ctx.run.|')).toContain('item')
    expect(
      complete('    ctx.run.|')?.options.find(
        (option) => option.label === 'item',
      )?.detail,
    ).toBe('int | None')
    const files = complete('    ctx.inputs.|')?.options.find(
      (option) => option.label === 'files',
    )
    expect(files?.info).toBe(
      'The files of a list input; a missing item is None.',
    )
    expect(labels('    ctx.target.|')).toContain('distribution_id')
  })

  it('starts after the characters already typed', () => {
    const result = complete('    ctx.lo|')!
    expect(result.from).toBe('    ctx.'.length)
    expect(result.options.map((option) => option.label)).toContain('log')
  })

  it('knows nothing about an unknown path', () => {
    expect(complete('    ctx.params.|')).toBeNull()
    expect(complete('    other.|')).toBeNull()
  })

  it('offers the SDK names on the import line and after @', () => {
    expect(labels('from opendatahub_flow import |', true)).toContain('step')
    expect(labels('from opendatahub_flow import Con|')).toContain('Context')
    expect(labels('@|', true)).toEqual(['step'])
  })

  it('offers the skeleton only in an empty script', () => {
    expect(labels('st|')).toEqual(['step'])
    expect(labels('x = 1\nst|')).toBeUndefined()
  })

  it('describes the members in the language of the translator', () => {
    const italian = sdkCompletionSource((key, values) =>
      key === 'backoffice.pipelines.scriptCode.sdk.log.info'
        ? 'riga informativa'
        : english(key, values),
    )
    const state = EditorState.create({ doc: '    ctx.log.' })
    const found = italian(new CompletionContext(state, 12, false))
    expect(found?.options.find((o) => o.label === 'info')?.info).toBe(
      'riga informativa',
    )
  })

  it('lists the members for a path', () => {
    expect(sdkMembers('ctx.log')).toEqual(['debug', 'info', 'warn', 'error'])
    expect(sdkMembers('ctx.nothing')).toEqual([])
  })
})
