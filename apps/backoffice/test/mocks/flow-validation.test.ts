import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { golden, invalidVectors, validVectors } from '../flows/vectors.ts'
import type { StepType } from '../../src/composables/engine-types.ts'
import { validateFlowYaml, type Registry } from './flow-validation.ts'

const stepTypes = JSON.parse(
  readFileSync(
    join(process.cwd(), '..', 'testdata/flows/steptypes.json'),
    'utf8',
  ),
) as StepType[]

const registry: Registry = {
  stepTypes,
  scripts: ['content.geometry', 'content.labels'],
}

function vector(name: string) {
  const found = invalidVectors.find((item) => item.name === name)
  if (!found) throw new Error(`no vector ${name}`)
  return found
}

function where(problem: { path: string; line?: number; column?: number }) {
  return `${problem.path}@${problem.line}`
}

describe('validateFlowYaml', () => {
  it.each(['cycle', 'no-steps', 'references'])(
    'finds the problems the engine lists for %s, with their lines',
    (name) => {
      const answer = validateFlowYaml(vector(name).text, registry)
      const expected = golden(vector(name)).problems ?? []
      expect(answer.valid).toBe(false)
      for (const problem of expected.filter((item) =>
        name === 'references' ? item.path.startsWith('steps[1].') : true,
      )) {
        const match = answer.problems.find(
          (item) =>
            item.path === problem.path && item.message === problem.message,
        )
        expect(match, `${where(problem)} ${problem.message}`).toBeDefined()
        expect(match?.line).toBe((problem as { line?: number }).line)
      }
    },
  )

  it.each(['finally', 'foreach', 'slice-mismatch'])(
    'answers like the engine for %s: the same problems at the same lines',
    (name) => {
      const answer = validateFlowYaml(vector(name).text, registry)
      const expected = golden(vector(name)).problems as {
        path: string
        message: string
        line: number
      }[]
      expect(
        answer.problems.map((item) => ({
          path: item.path,
          message: item.message,
          line: item.line,
        })),
      ).toEqual(
        expected.map((item) => ({
          path: item.path,
          message: item.message,
          line: item.line,
        })),
      )
    },
  )

  it('answers a finally step the way the engine does, one rule at a time', () => {
    const base =
      'format: 1\nname: probe\ntarget: distribution\nslice: content\nsteps:\n  - id: fetch\n    kind: builtin\n    uses: fetch.crawl\n    with: {url: "${distribution.accessURL}"}\n'
    const writer = (extra: string) =>
      `${base}  - id: write\n    kind: builtin\n    uses: catalog.enhancement\n${extra}    with: {slice: content, sourceVersion: v1}\n`
    const messages = (text: string) =>
      validateFlowYaml(text, registry).problems.map((item) => item.message)
    expect(messages(writer('    finally: true\n'))).toEqual([])
    expect(messages(writer(''))).toEqual([
      expect.stringContaining('must be a finally step'),
    ])
    expect(
      messages(
        writer(
          '    finally: true\n    stopIf:\n      - {field: steps.fetch.outputs.changed, equals: false}\n',
        ),
      ),
    ).toEqual([
      'a finally step runs after the run has ended and cannot have stopIf',
    ])
    expect(
      messages(
        `${writer('    finally: true\n')}  - id: late\n    kind: builtin\n    uses: fetch.crawl\n    after: [write]\n    with: {url: x}\n`,
      ),
    ).toEqual([
      'step late depends on finally step write; only finally steps may',
    ])
  })

  it('refuses the fetch slice on the writers and run.outcome outside a finally when', () => {
    const text =
      'format: 1\nname: probe\ntarget: distribution\nsteps:\n  - id: write\n    kind: builtin\n    uses: catalog.schema\n    when:\n      - {field: run.outcome, equals: failed}\n    with: {slice: fetch}\n'
    expect(
      validateFlowYaml(text, registry).problems.map((item) => item.message),
    ).toEqual(
      expect.arrayContaining([
        'the fetch slice is written by the fetch.* steps themselves; catalog.schema may not write it',
        '${run.outcome} is only available in the when of a finally step',
      ]),
    )
  })

  describe('forEach', () => {
    const flow = (feed: string, extra = '') =>
      `format: 1
name: probe
target: distribution
slice: gbfs
steps:
  - id: discover
    kind: builtin
    uses: gbfs.discover
    with: {url: "\${distribution.accessURL}"}
  - id: feed
    kind: builtin
    uses: fetch.download
${feed}
${extra}`
    const each =
      '    forEach: {items: "${steps.discover.outputs.feeds}", as: feed}'
    const messages = (text: string) =>
      validateFlowYaml(text, registry).problems.map((item) => item.message)

    it('lets the item be read in with and when, and nowhere else', () => {
      expect(
        messages(
          flow(
            each,
            '    when:\n      - {field: feed.name, equals: a}\n    with: {url: "${feed.url}"}\n',
          ),
        ),
      ).toEqual([])
      expect(
        messages(
          flow(
            each,
            '    stopIf:\n      - {field: feed.name, equals: a}\n    with: {url: x}\n',
          ),
        ),
      ).toEqual([
        'unknown reference ${feed.name}; start with distribution, dataset, params, run or steps',
      ])
      expect(messages(flow('', '    with: {url: "${feed.url}"}\n'))).toEqual([
        'unknown reference ${feed.url}; start with distribution, dataset, params, run or steps',
      ])
    })

    it('names the item in the list of roots inside a forEach step', () => {
      expect(messages(flow(each, '    with: {url: "${other.url}"}\n'))).toEqual(
        [
          'unknown reference ${other.url}; start with distribution, dataset, params, run, steps or feed',
        ],
      )
    })

    it('reads every output of the step as a list', () => {
      const after = (inputs: string) =>
        `${flow(each, '    with: {url: x}\n')}  - id: geo\n    kind: go\n    uses: geo.summarize\n    with: {features: "${inputs}"}\n`
      expect(messages(after('${steps.feed.outputs.snapshot}'))).toEqual([
        'input "features" takes a file, but ${steps.feed.outputs.snapshot} is a list',
      ])
      expect(messages(after('${steps.feed.outputs.snapshot.name}'))).toEqual([
        '${steps.feed.outputs.snapshot.name}: output snapshot of step feed is a list and has no fields',
      ])
    })

    it.each([
      [
        '{items: "${steps.discover.outputs.feeds}"}',
        'missing required field "as"',
      ],
      [
        '{items: "${steps.discover.outputs.feeds}", as: params}',
        'as "params" is a reference root; choose another name',
      ],
      [
        '{items: "${distribution.id}", as: feed}',
        'forEach items must be a list, but ${distribution.id} is a string',
      ],
      [
        '{items: "x", as: feed}',
        'forEach items must be exactly one reference to a list, such as ${steps.discover.outputs.feeds}; found "x"',
      ],
      [
        '{items: "${steps.discover.outputs.feeds}", as: feed, maxItems: 501}',
        'maxItems must be between 1 and 500, found 501',
      ],
      [
        '{items: "${steps.discover.outputs.feeds}", as: feed, maxParallel: 1.5}',
        'maxParallel must be an integer, found a number',
      ],
    ])('refuses forEach %s', (value, message) => {
      expect(
        messages(flow(`    forEach: ${value}`, '    with: {url: x}\n')),
      ).toEqual([message])
    })

    it('refuses forEach on a finally step', () => {
      expect(
        messages(flow(`${each}\n    finally: true`, '    with: {url: x}\n')),
      ).toEqual([
        'a finally step runs once, after the run has ended, and cannot have forEach',
      ])
    })

    it('draws the edge of the list reference', () => {
      expect(
        validateFlowYaml(flow(each, '    with: {url: x}\n'), registry).graph,
      ).toEqual({
        edges: [{ from: 'discover', to: 'feed', via: 'feeds' }],
      })
    })
  })

  it('reports a syntax error with its line and nothing else', () => {
    const answer = validateFlowYaml(
      'format: 1\nsteps:\n  - id: a\n   bad: [',
      registry,
    )
    expect(answer.valid).toBe(false)
    expect(answer.problems.every((item) => item.line !== undefined)).toBe(true)
  })

  it('names the input a step type needs', () => {
    const answer = validateFlowYaml(
      'format: 1\nname: probe\ntarget: distribution\nsteps:\n  - id: fetch\n    kind: builtin\n    uses: fetch.crawl\n',
      registry,
    )
    expect(answer.problems).toEqual([
      expect.objectContaining({
        path: 'steps[0]',
        message: 'step type fetch.crawl needs input "url"',
        line: 5,
      }),
    ])
  })

  describe('a script named in two forms', () => {
    const flow = (...uses: string[]) =>
      `format: 1\nname: probe\ntarget: distribution\nsteps:\n${uses
        .map(
          (item, index) =>
            `  - id: s${index}\n    kind: script\n    uses: ${item}\n`,
        )
        .join('')}`
    const messages = (text: string) =>
      validateFlowYaml(text, registry).problems.map((item) => ({
        path: item.path,
        message: item.message,
        line: item.line,
      }))

    it('refuses mixing the forms of one script, at the step that differs', () => {
      expect(messages(flow('content.geometry@3', 'content.geometry'))).toEqual([
        {
          path: 'steps[1].uses',
          message:
            'script content.geometry is used as "content.geometry" here and as "content.geometry@3" at steps[0].uses; a run resolves one revision per script, so name it the same way in every step',
          line: 10,
        },
      ])
      expect(
        messages(flow('content.geometry', 'content.geometry@3')),
      ).toHaveLength(1)
    })

    it('refuses two different pinned revisions and names every step that differs from the first', () => {
      expect(
        messages(
          flow('content.geometry@3', 'content.geometry@4', 'content.geometry'),
        ).map((item) => item.path),
      ).toEqual(['steps[1].uses', 'steps[2].uses'])
    })

    it('accepts one form throughout, and different scripts in different forms', () => {
      expect(
        messages(flow('content.geometry@3', 'content.geometry@3')),
      ).toEqual([])
      expect(messages(flow('content.geometry', 'content.geometry'))).toEqual([])
      expect(messages(flow('content.geometry@3', 'content.labels'))).toEqual([])
    })
  })

  describe('layout', () => {
    const probe = validVectors.find((item) => item.name === 'content')!

    it('accepts the positions the canvas writes and ignores what they name', () => {
      const text = `${probe.text}layout:\n  trigger: {x: 0, y: 40}\n  nodes:\n    fetch: {x: 340, y: 0}\n    gone: {x: 680, y: 0}\n`
      expect(validateFlowYaml(text, registry).problems).toEqual([])
    })

    it('accepts every valid vector with a layout of its steps', () => {
      for (const item of validVectors.filter(
        (vector) => !/^layout:/m.test(vector.text),
      )) {
        const nodes = [...item.text.matchAll(/^ {2}- id: (\S+)/gm)]
          .map((match, index) => `    ${match[1]}: {x: ${index * 340}, y: 0}`)
          .join('\n')
        const text = `${item.text.trimEnd()}\nlayout:\n  nodes:\n${nodes}\n`
        expect(validateFlowYaml(text, registry).problems, item.name).toEqual([])
      }
    })

    it('wants a mapping', () => {
      const answer = validateFlowYaml(`${probe.text}layout: 3\n`, registry)
      expect(answer.problems.map((item) => item.path)).toEqual(['layout'])
    })
  })

  it('accepts every valid vector', () => {
    for (const item of validVectors) {
      const answer = validateFlowYaml(item.text, registry)
      expect(
        answer.problems,
        `${item.name}: ${answer.problems.map((p) => p.message).join('; ')}`,
      ).toEqual([])
    }
  })
})
