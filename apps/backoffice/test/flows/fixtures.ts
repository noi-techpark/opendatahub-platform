import { loadFlow, type FlowDoc } from '../../src/flowdoc/document.ts'

export const demo = `format: 1
name: demo
description: Demo flow.
target: distribution
concurrency: {runs: 4, steps: 4}
params:
  pageSize: {type: integer, default: 200, description: Records per page.}   # page size
steps:
  # leading comment of fetch
  - id: fetch
    kind: builtin
    uses: fetch.crawl                 # trailing comment
    with:
      url: \${distribution.accessURL}
      pageSize: \${params.pageSize}
    stopIf:
      - {field: steps.fetch.outputs.changed, equals: false}
    retry: {maxAttempts: 3, backoffSeconds: 60}

  # Branch: schema of the records.
  - id: schema
    kind: go
    uses: records.schema
    with: {records: "\${steps.fetch.outputs.records}"}
  - id: write
    kind: builtin
    uses: catalog.enhancement
    after: [schema]
    when:
      - {field: distribution.nature, notIn: [realtime]}
    with:
      slice: content
      recordCount: \${steps.schema.outputs.recordCount}
      sourceVersion: "v-\${steps.fetch.outputs.sourceVersion}"
`

export function load(text: string = demo): FlowDoc {
  return loadFlow(text)
}

export interface LineChange {
  removed: string[]
  added: string[]
}

// The lines that differ between two texts, as one hunk between their common head and tail.
export function changedLines(before: string, after: string): LineChange {
  const a = before.split('\n')
  const b = after.split('\n')
  let head = 0
  while (head < a.length && head < b.length && a[head] === b[head]) {
    head++
  }
  let tail = 0
  while (
    tail < a.length - head &&
    tail < b.length - head &&
    a[a.length - 1 - tail] === b[b.length - 1 - tail]
  ) {
    tail++
  }
  return {
    removed: a.slice(head, a.length - tail),
    added: b.slice(head, b.length - tail),
  }
}

// Replaces one exact occurrence, so a fixture edit that no longer matches fails loudly.
export function replaceOnce(text: string, from: string, to: string): string {
  const first = text.indexOf(from)
  if (first < 0 || text.indexOf(from, first + 1) >= 0) {
    throw new Error(
      `expected exactly one occurrence of ${JSON.stringify(from)}`,
    )
  }
  return text.slice(0, first) + to + text.slice(first + from.length)
}

export function comments(text: string): string[] {
  return text
    .split('\n')
    .map((line) => /(?:^|\s)#.*$/.exec(line)?.[0].trim() ?? '')
    .filter((comment) => comment !== '')
}

export function expectClean(flow: FlowDoc): FlowDoc {
  if (flow.syntaxProblems.length > 0) {
    throw new Error(
      `broken YAML: ${flow.syntaxProblems[0]!.message}\n${flow.text}`,
    )
  }
  return flow
}
