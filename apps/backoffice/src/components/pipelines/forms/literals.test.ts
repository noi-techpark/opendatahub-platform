import { describe, expect, it } from 'vitest'
import { buildCondition, draftOf } from './condition-draft.ts'
import { literalText, parseLiteral } from './literals.ts'

describe('literal values', () => {
  it.each([
    ['string', 'a b', 'a b'],
    ['string', '', undefined],
    ['integer', ' 42 ', 42],
    ['number', '1.5', 1.5],
    ['boolean', 'false', false],
    ['list', '["a", 2]', ['a', 2]],
    ['object', '{"k": 1}', { k: 1 }],
    ['any', '7', 7],
    ['any', 'true', true],
    ['any', '"7"', '7'],
    ['any', 'hello', 'hello'],
    ['any', '[1]', [1]],
    ['integer', '', undefined],
  ] as const)('reads %s %j as %j', (type, text, expected) => {
    expect(parseLiteral(text, type)).toEqual({ ok: true, value: expected })
  })

  const K = 'backoffice.pipelines.forms.literal'

  it.each([
    ['integer', '1.5', { key: `${K}.wholeNumber` }],
    ['number', 'x', { key: `${K}.number` }],
    ['boolean', 'maybe', { key: `${K}.boolean` }],
    [
      'list',
      '{"a": 1}',
      { key: `${K}.list`, values: { example: '["a", "b"]' } },
    ],
    ['list', '[1,', { key: `${K}.jsonList` }],
    [
      'object',
      '[1]',
      { key: `${K}.object`, values: { example: '{"key": "value"}' } },
    ],
    ['file', 'x', { key: `${K}.file` }],
  ] as const)('refuses %s %j', (type, text, issue) => {
    expect(parseLiteral(text, type)).toEqual({ ok: false, issue })
  })

  it('writes a value back the way it was read', () => {
    expect(literalText(['a', 'b'], 'list')).toBe('[\n  "a",\n  "b"\n]')
    expect(literalText(5, 'integer')).toBe('5')
    expect(literalText('7', 'any')).toBe('"7"')
    expect(literalText('plain', 'any')).toBe('plain')
    expect(literalText(undefined, 'string')).toBe('')
  })
})

describe('building a condition from the form', () => {
  const draft = (field: string, operator: string, value: string) =>
    ({ field, operator, value }) as Parameters<typeof buildCondition>[0]

  it('types a value by the field it compares', () => {
    expect(
      buildCondition(draft('params.pageSize', 'equals', '5'), 'integer'),
    ).toEqual({
      kind: 'ok',
      condition: { field: 'params.pageSize', equals: 5 },
    })
    expect(
      buildCondition(draft('params.name', 'equals', '5'), 'string'),
    ).toEqual({
      kind: 'ok',
      condition: { field: 'params.name', equals: '5' },
    })
    expect(
      buildCondition(draft('steps.a.outputs.n', 'equals', '5'), 'any'),
    ).toEqual({
      kind: 'ok',
      condition: { field: 'steps.a.outputs.n', equals: 5 },
    })
  })

  it('builds lists from comma-separated items and maps choices back to their values', () => {
    expect(buildCondition(draft('f', 'in', 'a, b ,,c'), 'string')).toEqual({
      kind: 'ok',
      condition: { field: 'f', in: ['a', 'b', 'c'] },
    })
    expect(
      buildCondition(draft('f', 'in', '2, 3'), 'integer', [1, 2, 3]),
    ).toEqual({
      kind: 'ok',
      condition: { field: 'f', in: [2, 3] },
    })
  })

  it('refuses a value outside the choices', () => {
    expect(
      buildCondition(
        draft('distribution.nature', 'equals', 'daily'),
        'string',
        ['static', 'realtime'],
      ),
    ).toEqual({
      kind: 'error',
      issue: {
        key: 'backoffice.pipelines.forms.condition.chooseOne',
        values: { choices: 'static, realtime' },
      },
    })
  })

  it('stays incomplete until there is a field and a value', () => {
    expect(buildCondition(draft('', 'equals', 'x'), 'any')).toEqual({
      kind: 'incomplete',
    })
    expect(buildCondition(draft('f', 'equals', ''), 'any')).toEqual({
      kind: 'incomplete',
    })
    expect(buildCondition(draft('f', 'in', ' , '), 'any')).toEqual({
      kind: 'incomplete',
    })
  })

  it('needs a number after greater than and less than', () => {
    expect(buildCondition(draft('f', 'greaterThan', '0.5'), 'any')).toEqual({
      kind: 'ok',
      condition: { field: 'f', greaterThan: 0.5 },
    })
    expect(buildCondition(draft('f', 'lessThan', 'x'), 'any')).toEqual({
      kind: 'error',
      issue: { key: 'backoffice.pipelines.forms.literal.number' },
    })
  })

  it('builds exists from the choice', () => {
    expect(buildCondition(draft('f', 'exists', 'false'), 'any')).toEqual({
      kind: 'ok',
      condition: { field: 'f', exists: false },
    })
  })

  it('reads an existing condition back into the form', () => {
    expect(draftOf({ field: 'f', notIn: ['a', 3] })).toEqual({
      field: 'f',
      operator: 'notIn',
      value: 'a, 3',
    })
    expect(draftOf({ field: 'f', exists: true })).toEqual({
      field: 'f',
      operator: 'exists',
      value: 'true',
    })
  })
})
