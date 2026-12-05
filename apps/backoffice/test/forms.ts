import {
  flushPromises,
  mount,
  type DOMWrapper,
  type VueWrapper,
} from '@vue/test-utils'
import { defineComponent, h, shallowRef, type Component } from 'vue'
import { loadFlow, type FlowDoc } from '../src/flowdoc/index.ts'
import type { StepType } from '../src/composables/engine-types.ts'
import { enterText } from '@opendatahub/catalog-ui/testing/search-select'

export const flowText = `format: 1
name: demo
description: Demo flow.
target: distribution
params:
  pageSize: {type: integer, default: 200, description: Records per page.}
  feeds:
    type: list
    default: [a, b]
steps:
  - id: fetch
    kind: builtin
    uses: fetch.crawl
    with:
      url: \${distribution.accessURL}
  - id: schema
    kind: go
    uses: records.schema
    with:
      records: \${steps.fetch.outputs.records}
  - id: geometry
    kind: script
    uses: content.geometry
    outputs:
      features: {type: file}
      stats: {type: object}
  - id: write
    kind: builtin
    uses: catalog.enhancement
    after: [schema]
    when:
      - {field: distribution.nature, notIn: [realtime]}
`

function port(
  type: string,
  required = false,
  description = '',
  extra: Record<string, unknown> = {},
) {
  return { type, required, description, ...extra }
}

export const stepTypes = [
  {
    uses: 'fetch.crawl',
    title: 'Download all pages',
    summary: 'Download all pages.',
    category: 'fetch',
    kind: 'builtin',
    pool: 'builtin',
    description: 'Crawls the distribution.',
    inputs: {
      url: port('string', true, 'Where to crawl.', {
        label: 'Source address',
        help: "Where to download from; the distribution's access URL.",
        default: '${distribution.accessURL}',
        example: '${distribution.accessURL}',
      }),
      pageSize: port('integer', false, '', {
        label: 'Records per page',
        help: 'How many records to ask for at a time.',
        optional: true,
        example: '200',
      }),
    },
    outputs: {
      records: port('list', true),
      changed: port('boolean', true),
      sourceVersion: port('string', true),
    },
    grants: ['network'],
    dryRun: 'same',
  },
  {
    uses: 'records.schema',
    title: 'Describe the records',
    summary: 'Describe the records.',
    category: 'query',
    kind: 'go',
    pool: 'compute',
    description: 'Infers the schema.',
    inputs: { records: port('list', true) },
    outputs: {
      schema: port('object', true),
      recordCount: port('integer', true),
    },
    grants: [],
    dryRun: 'same',
  },
  {
    uses: 'catalog.enhancement',
    title: 'Write the enhancement',
    summary: 'Write the enhancement.',
    category: 'write',
    kind: 'builtin',
    pool: 'builtin',
    description: 'Writes one slice.',
    inputs: {
      slice: port('string', true, '', {
        label: 'Kind of data',
        help: 'Which part of the enhancement this flow owns.',
        example: 'content',
      }),
      facts: port('list', false, '', { label: 'Facts' }),
      recordCount: port('integer', false, '', {
        label: 'Number of records',
        suggest: { fromOutput: 'recordCount' },
      }),
      sourceVersion: port('string', false, '', { label: 'Source version' }),
      features: port('file', false, '', {
        label: 'Map features',
        optional: true,
      }),
    },
    outputs: { written: port('boolean', true) },
    grants: ['catalog-write'],
    dryRun: 'validate',
  },
] as StepType[]

export interface Harness {
  wrapper: VueWrapper
  flow: () => FlowDoc
  text: () => string
  definition: () => Record<string, unknown>
  step: (id: string) => Record<string, unknown>
}

// Mounts a form under a parent that keeps the document, as the editor page does.
export function harness(
  component: Component,
  props: Record<string, unknown>,
  text: string = flowText,
): Harness {
  const flow = shallowRef<FlowDoc>(loadFlow(text))
  const host = defineComponent({
    setup: () => () =>
      h(component, {
        ...props,
        flow: flow.value,
        'onUpdate:flow': (next: FlowDoc) => {
          flow.value = next
        },
      }),
  })
  const wrapper = mount(host, { attachTo: document.body })
  const definition = () => flow.value.definition as Record<string, unknown>
  return {
    wrapper,
    flow: () => flow.value,
    text: () => flow.value.text,
    definition,
    step: (id: string) =>
      (definition().steps as Record<string, unknown>[]).find(
        (step) => step.id === id,
      ) as Record<string, unknown>,
  }
}

// Types into a field and leaves it; `setValue` fires `change`, which is when the forms commit.
export async function enter(field: DOMWrapper<Element>, value: string) {
  if (field.attributes('role') === 'combobox') {
    await enterText(field, value)
    return
  }
  await field.setValue(value)
  await flushPromises()
}

export function byLabel(root: VueWrapper | DOMWrapper<Element>, text: string) {
  const label = root
    .findAll('label')
    .find((item) => item.text().startsWith(text))
  if (!label) {
    throw new Error(`No label "${text}"`)
  }
  return root.find(`#${CSS.escape(label.attributes('for')!)}`)
}
