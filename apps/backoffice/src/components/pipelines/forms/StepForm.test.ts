import { afterEach, describe, expect, it } from 'vitest'
import { flushPromises, type DOMWrapper } from '@vue/test-utils'
import { loadFlow } from '../../../flowdoc/index.ts'
import { mapProblems } from './problems.ts'
import StepForm from './StepForm.vue'
import {
  byLabel,
  enter,
  flowText,
  harness,
  stepTypes,
  type Harness,
} from '../../../../test/forms.ts'
import {
  leave,
  listedRows,
  typeInto,
} from '@opendatahub/catalog-ui/testing/search-select'

let current: Harness | undefined

afterEach(() => {
  current?.wrapper.unmount()
  current = undefined
})

function mountStep(
  stepId: string,
  extra: Record<string, unknown> = {},
  text = flowText,
) {
  current = harness(StepForm, { stepId, stepTypes, ...extra }, text)
  return current
}

function row(h: Harness, input: string) {
  return h.wrapper.find(`[data-input="${input}"]`)
}

function optionValues(select: DOMWrapper<Element>) {
  return select
    .findAll('option')
    .map((option) => option.attributes('value'))
    .filter((value) => value !== '')
}

async function openPicker(h: Harness, input: string) {
  await row(h, input).find('[data-testid="map-picker"]').trigger('click')
  await flushPromises()
}

function offered(h: Harness, input: string) {
  return row(h, input)
    .findAll('[data-candidate]')
    .map((item) => item.attributes('data-path'))
}

async function pickCandidate(h: Harness, input: string, path: string) {
  await openPicker(h, input)
  await row(h, input)
    .find(`[data-candidate][data-path="${path}"]`)
    .trigger('click')
  await flushPromises()
}

describe('step identity', () => {
  it('shows the step and writes the name into the file', async () => {
    const h = mountStep('fetch')
    expect(h.wrapper.text()).toContain('Download all pages')
    await enter(byLabel(h.wrapper, 'Name'), 'Crawl the source')
    expect(h.step('fetch').name).toBe('Crawl the source')
    await enter(byLabel(h.wrapper, 'Name'), '')
    expect(h.step('fetch').name).toBeUndefined()
  })

  it('shows what the document refused beside the field', async () => {
    const h = mountStep('geometry')
    const uses = byLabel(h.wrapper, 'Script')
    await enter(uses, '')
    const message = h.wrapper.find('[id$="-error"]')
    expect(message.text()).toContain('Uses must not be empty')
    expect(uses.attributes('aria-invalid')).toBe('true')
    expect(uses.attributes('aria-describedby')).toContain(
      message.attributes('id'),
    )
    expect(h.step('geometry').uses).toBe('content.geometry')
    await enter(uses, 'content.shapes')
    expect(h.wrapper.find('[id$="-error"]').exists()).toBe(false)
    expect(h.step('geometry').uses).toBe('content.shapes')
  })

  it('offers the step types by title in groups and writes the chosen one', async () => {
    const h = mountStep('write')
    const uses = byLabel(h.wrapper, 'What this step does')
    expect(
      uses.findAll('optgroup').map((group) => group.attributes('label')),
    ).toEqual(['Fetch', 'Query', 'Write'])
    expect(uses.findAll('option').map((option) => option.text())).toEqual([
      'Download all pages',
      'Describe the records',
      'Write the enhancement',
    ])
    await uses.setValue('fetch.crawl')
    expect(h.step('write').uses).toBe('fetch.crawl')
  })

  it('has no kind to choose: the kind follows the step type', async () => {
    const h = mountStep('write')
    expect(h.wrapper.findAll('label').map((item) => item.text())).not.toContain(
      'Kind',
    )
    await byLabel(h.wrapper, 'What this step does').setValue('records.schema')
    expect(h.step('write')).toMatchObject({
      kind: 'go',
      uses: 'records.schema',
    })
  })

  it('names a step without a name of its own after its type', () => {
    const h = mountStep('fetch')
    expect(
      (byLabel(h.wrapper, 'Name').element as HTMLInputElement).placeholder,
    ).toBe('Download all pages')
  })
})

describe('inputs from the step type', () => {
  it('has a field for every declared port, with its label, and says what is required', () => {
    const h = mountStep('write')
    expect(
      h.wrapper
        .findAll('[data-input]')
        .map((item) => item.attributes('data-input')),
    ).toEqual(['slice', 'facts', 'recordCount', 'sourceVersion', 'features'])
    expect(row(h, 'slice').text()).toContain('Kind of data')
    expect(row(h, 'slice').text()).toContain('required')
    expect(row(h, 'slice').text()).toContain(
      'Which part of the enhancement this flow owns.',
    )
    expect(row(h, 'facts').text()).not.toContain('required')
  })

  it('has one field for each input: a typed value or a mapped chip, never a mode switch', () => {
    const h = mountStep('schema')
    expect(h.wrapper.find('input[type="radio"]').exists()).toBe(false)
    expect(row(h, 'records').find('[data-testid="mapped-chip"]').exists()).toBe(
      true,
    )
    expect(row(h, 'records').find('input[type="text"]').exists()).toBe(false)
    const write = mountStep('write')
    expect(row(write, 'slice').find('input[type="text"]').exists()).toBe(true)
    expect(
      (row(write, 'slice').find('input').element as HTMLInputElement)
        .placeholder,
    ).toBe('content')
  })

  it('folds the optional inputs under Optional', () => {
    const h = mountStep('fetch')
    const optional = h.wrapper.find('[data-section="optional-inputs"]')
    const toggle = optional.get('button[aria-expanded]')
    expect(toggle.text()).toBe('Optional (1)')
    expect(optional.find('[data-input="pageSize"]').exists()).toBe(true)
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(
      h.wrapper
        .find('[data-section="inputs"] > [data-input="pageSize"]')
        .exists(),
    ).toBe(false)
  })

  it('keeps Optional open while the last value in it is cleared', async () => {
    const h = mountStep(
      'fetch',
      {},
      flowText.replace(
        '      url: ${distribution.accessURL}\n',
        '      url: ${distribution.accessURL}\n      pageSize: ${params.pageSize}\n',
      ),
    )
    const section = () => h.wrapper.find('[data-section="optional-inputs"]')
    const expanded = () =>
      section().get('button[aria-expanded]').attributes('aria-expanded')
    expect(expanded()).toBe('true')
    await row(h, 'pageSize')
      .find('[data-testid="clear-mapping"]')
      .trigger('click')
    expect(h.step('fetch').with).toEqual({ url: '${distribution.accessURL}' })
    expect(expanded()).toBe('true')
  })

  it('shows an input with a default as pre-wired, until it is changed', async () => {
    const h = mountStep(
      'fetch',
      {},
      flowText.replace('    with:\n      url: ${distribution.accessURL}\n', ''),
    )
    const chip = row(h, 'url').find('[data-testid="prewired-chip"]')
    expect(chip.text()).toContain('from distribution · access URL')
    expect(h.step('fetch').with).toBeUndefined()
    await chip.find('button').trigger('click')
    expect(row(h, 'url').find('[data-testid="prewired-chip"]').exists()).toBe(
      false,
    )
    await enter(byLabel(row(h, 'url'), 'Source address'), 'https://x.test/api')
    expect(h.step('fetch').with).toEqual({ url: 'https://x.test/api' })
  })

  it('lists only upstream outputs of the port type in the map picker', async () => {
    const h = mountStep('write')
    await openPicker(h, 'recordCount')
    expect(offered(h, 'recordCount')).toEqual([
      'steps.schema.outputs.recordCount',
      'params.pageSize',
    ])
    await openPicker(h, 'recordCount')
    await openPicker(h, 'facts')
    expect(offered(h, 'facts')).toEqual([
      'steps.fetch.outputs.records',
      'params.feeds',
    ])
  })

  it('writes the words people read, not the reference, on every candidate', async () => {
    const h = mountStep('write')
    await openPicker(h, 'recordCount')
    expect(
      row(h, 'recordCount')
        .findAll('[data-candidate]')
        .map((item) => item.text()),
    ).toEqual(['schema › recordCountinteger', 'settings › pageSizeinteger'])
  })

  it('separates the steps before from steps that would gain a dependency', async () => {
    const h = mountStep('write')
    await openPicker(h, 'sourceVersion')
    const headings = row(h, 'sourceVersion')
      .findAll('[role="group"] > span > span.font-bold')
      .map((item) => item.text())
    expect(headings[0]).toBe('Steps before this one')
    expect(headings).not.toContain(
      'Other steps (this step then waits for them)',
    )
    await openPicker(h, 'sourceVersion')
    await openPicker(h, 'features')
    expect(
      row(h, 'features')
        .findAll('[role="group"] > span > span.font-bold')
        .map((item) => item.text()),
    ).toEqual(['Other steps (this step then waits for them)'])
  })

  it('does not offer the outputs of steps downstream', async () => {
    const h = mountStep('fetch')
    await openPicker(h, 'pageSize')
    expect(offered(h, 'pageSize')).toEqual(['params.pageSize'])
  })

  it('writes the chosen output as a reference and shows it as a chip', async () => {
    const h = mountStep('write')
    await pickCandidate(h, 'recordCount', 'steps.schema.outputs.recordCount')
    expect(h.step('write').with).toEqual({
      recordCount: '${steps.schema.outputs.recordCount}',
    })
    expect(h.text()).toContain(
      'recordCount: ${steps.schema.outputs.recordCount}',
    )
    expect(
      row(h, 'recordCount').find('[data-testid="mapped-chip"]').text(),
    ).toContain('schema › recordCount')
  })

  it('maps a value dropped from the input column and refuses one of the wrong type', async () => {
    const h = mountStep('write')
    const drop = (input: string, path: string) =>
      row(h, input).trigger('drop', {
        dataTransfer: {
          types: ['application/x-opendatahub-ref'],
          getData: () => path,
        },
      })
    await drop('recordCount', 'steps.schema.outputs.recordCount')
    expect(h.step('write').with).toEqual({
      recordCount: '${steps.schema.outputs.recordCount}',
    })
    await drop('sourceVersion', 'steps.schema.outputs.recordCount')
    expect(row(h, 'sourceVersion').text()).toContain(
      'That is of type integer, but Source version takes string.',
    )
  })

  it('shows a reference that is already set and clears it back to typing', async () => {
    const h = mountStep('schema')
    const chip = row(h, 'records').find('[data-testid="mapped-chip"]')
    expect(chip.text()).toContain('fetch › records')
    await chip.find('button').trigger('click')
    expect(h.step('schema').with).toBeUndefined()
    expect(row(h, 'records').find('[data-testid="mapped-chip"]').exists()).toBe(
      false,
    )
    expect(row(h, 'records').find('input[type="text"]').exists()).toBe(false)
  })

  it('keeps a reference that is no longer on offer visible instead of hiding it', () => {
    const h = mountStep(
      'schema',
      {},
      flowText.replace(
        'records: ${steps.fetch.outputs.records}',
        'records: ${steps.fetch.outputs.rows}',
      ),
    )
    expect(
      row(h, 'records').find('[data-testid="mapped-chip"]').text(),
    ).toContain('fetch › rows')
  })

  it('writes a literal typed for the port', async () => {
    const h = mountStep('write')
    await enter(byLabel(row(h, 'slice'), 'Kind of data'), 'content')
    expect(h.step('write').with).toEqual({ slice: 'content' })
  })

  it('refuses a literal of the wrong type and says why', async () => {
    const h = mountStep('fetch')
    const field = byLabel(row(h, 'pageSize'), 'Records per page')
    await enter(field, '1.5')
    expect(row(h, 'pageSize').text()).toContain('Enter a whole number.')
    expect(field.attributes('aria-invalid')).toBe('true')
    expect(h.step('fetch').with).toEqual({ url: '${distribution.accessURL}' })
    await enter(field, '50')
    expect(h.step('fetch').with).toMatchObject({ pageSize: 50 })
  })

  it('has no typed value for a file, only a source', () => {
    const h = mountStep('write')
    expect(row(h, 'features').find('input').exists()).toBe(false)
    expect(row(h, 'features').text()).toContain('A file comes from a step')
    expect(row(h, 'features').find('[data-testid="map-picker"]').exists()).toBe(
      true,
    )
  })

  it('lets a script step take inputs of any name', async () => {
    const h = mountStep('geometry')
    expect(h.wrapper.findAll('[data-input]')).toHaveLength(0)
    await enter(byLabel(h.wrapper, 'Add an input'), 'features')
    await h.wrapper
      .findAll('button')
      .find((b) => b.text() === 'Add input')!
      .trigger('click')
    expect(row(h, 'features').exists()).toBe(true)
    await pickCandidate(h, 'features', 'params.feeds')
    expect(h.step('geometry').with).toEqual({ features: '${params.feeds}' })
  })

  it('refuses an input name the engine would reject', async () => {
    const h = mountStep('geometry')
    await enter(byLabel(h.wrapper, 'Add an input'), '1bad')
    await h.wrapper
      .findAll('button')
      .find((b) => b.text() === 'Add input')!
      .trigger('click')
    expect(h.wrapper.text()).toContain('An input name starts with a letter')
    expect(h.wrapper.findAll('[data-input]')).toHaveLength(0)
  })
})

describe('conditions', () => {
  const when = (h: Harness) => h.step('write').when as unknown[]

  it('shows the stored conditions in the form', () => {
    const h = mountStep('write')
    const section = h.wrapper.find('[data-conditions="when"]')
    expect(
      (byLabel(section, 'Condition 1 field').element as HTMLInputElement).value,
    ).toBe('distribution.nature')
    expect(
      (byLabel(section, 'Condition 1 operator').element as HTMLSelectElement)
        .value,
    ).toBe('notIn')
    const boxes = section.findAll('input[type="checkbox"]')
    expect(
      boxes.map((box) => (box.element as HTMLInputElement).checked),
    ).toEqual([false, true, false])
  })

  it('changes the value of a condition through the choices of its field', async () => {
    const h = mountStep('write')
    const section = h.wrapper.find('[data-conditions="when"]')
    await section.findAll('input[type="checkbox"]')[0]!.setValue(true)
    expect(when(h)).toEqual([
      { field: 'distribution.nature', notIn: ['realtime', 'static'] },
    ])
  })

  it('adds a condition only once it is complete', async () => {
    const h = mountStep('write')
    const section = h.wrapper.find('[data-conditions="when"]')
    await section
      .findAll('button')
      .find((b) => b.text() === 'Add condition')!
      .trigger('click')
    await enter(byLabel(section, 'Condition 2 field'), 'params.pageSize')
    expect(when(h)).toHaveLength(1)
    await enter(byLabel(section, 'Condition 2 operator'), 'greaterThan')
    expect(when(h)).toHaveLength(1)
    await enter(byLabel(section, 'Condition 2 value'), '100')
    expect(when(h)).toEqual([
      { field: 'distribution.nature', notIn: ['realtime'] },
      { field: 'params.pageSize', greaterThan: 100 },
    ])
    expect(section.findAll('fieldset[data-condition]')).toHaveLength(2)
  })

  it('shows why a value is not accepted and keeps the file as it was', async () => {
    const h = mountStep('write')
    const section = h.wrapper.find('[data-conditions="when"]')
    await section
      .findAll('button')
      .find((b) => b.text() === 'Add condition')!
      .trigger('click')
    await enter(byLabel(section, 'Condition 2 field'), 'params.pageSize')
    await enter(byLabel(section, 'Condition 2 operator'), 'lessThan')
    const value = byLabel(section, 'Condition 2 value')
    await enter(value, 'many')
    expect(section.text()).toContain('Enter a number.')
    expect(value.attributes('aria-invalid')).toBe('true')
    expect(when(h)).toHaveLength(1)
  })

  it('shows the message of an edit the document refuses', async () => {
    const h = mountStep('write')
    const section = h.wrapper.find('[data-conditions="when"]')
    await enter(byLabel(section, 'Condition 1 field'), '  ')
    await flushPromises()
    expect(when(h)).toEqual([
      { field: 'distribution.nature', notIn: ['realtime'] },
    ])
  })

  it('removes a condition', async () => {
    const h = mountStep('write')
    const section = h.wrapper.find('[data-conditions="when"]')
    await section
      .find('button[aria-label="Remove Condition 1"]')
      .trigger('click')
    expect(h.step('write').when).toBeUndefined()
    expect(section.findAll('fieldset[data-condition]')).toHaveLength(0)
  })

  it('offers a step its own outputs in stopIf but not in when', async () => {
    const h = mountStep('write')
    const fields = async (list: string, label: string) => {
      const section = h.wrapper.find(`[data-conditions="${list}"]`)
      await section
        .findAll('button')
        .find((b) => b.text() === 'Add condition')!
        .trigger('click')
      await typeInto(byLabel(section, label), 'steps.write')
      const rows = listedRows()
      await leave(byLabel(section, label))
      return rows
    }
    expect(await fields('stopIf', 'Stop condition 1 field')).toContain(
      'steps.write.outputs.writtenboolean',
    )
    expect(await fields('when', 'Condition 2 field')).not.toContain(
      'steps.write.outputs.writtenboolean',
    )
  })

  it('writes a stopIf condition on the step output', async () => {
    const h = mountStep('fetch')
    const section = h.wrapper.find('[data-conditions="stopIf"]')
    await section
      .findAll('button')
      .find((b) => b.text() === 'Add condition')!
      .trigger('click')
    await enter(
      byLabel(section, 'Stop condition 1 field'),
      'steps.fetch.outputs.changed',
    )
    await enter(byLabel(section, 'Stop condition 1 value'), 'false')
    expect(h.step('fetch').stopIf).toEqual([
      { field: 'steps.fetch.outputs.changed', equals: false },
    ])
  })
})

describe('finally', () => {
  const asFinally = flowText.replace(
    '    uses: catalog.enhancement\n',
    '    uses: catalog.enhancement\n    finally: true\n',
  )

  it('writes the flag and removes it again', async () => {
    const h = mountStep('write')
    const section = h.wrapper.find('[data-section="finally"]')
    const box = section.find('input[type="checkbox"]')
    expect((box.element as HTMLInputElement).checked).toBe(false)
    await box.setValue(true)
    expect(h.step('write').finally).toBe(true)
    await section.find('input[type="checkbox"]').setValue(false)
    expect(h.step('write').finally).toBeUndefined()
  })

  it('refuses the flag while another step waits for the step', async () => {
    const h = mountStep('fetch')
    const section = h.wrapper.find('[data-section="finally"]')
    await section.find('input[type="checkbox"]').setValue(true)
    expect(section.text()).toContain('only finally steps may')
    expect(h.step('fetch').finally).toBeUndefined()
  })

  it('offers run.outcome in the conditions of a finally step only', async () => {
    const offered = async (text?: string) => {
      const h = mountStep('write', {}, text)
      const section = h.wrapper.find('[data-conditions="when"]')
      await typeInto(byLabel(section, 'Condition 1 field'), 'run.')
      const rows = listedRows()
      h.wrapper.unmount()
      return rows
    }
    expect(await offered()).not.toContain('run.outcomestring')
    expect(await offered(asFinally)).toContain('run.outcomestring')
  })

  it('hides the stop conditions of a finally step', () => {
    expect(
      mountStep('write').wrapper.find('[data-conditions="stopIf"]').exists(),
    ).toBe(true)
    expect(
      mountStep('write', {}, asFinally)
        .wrapper.find('[data-conditions="stopIf"]')
        .exists(),
    ).toBe(false)
  })

  it('keeps showing a stop condition a finally step already has, so it can be removed', () => {
    const text = asFinally.replace(
      '    after: [schema]\n',
      '    after: [schema]\n    stopIf:\n      - {field: steps.schema.outputs.recordCount, equals: 0}\n',
    )
    const h = mountStep('write', {}, text)
    expect(h.wrapper.find('[data-conditions="stopIf"]').exists()).toBe(true)
  })
})

describe('timeout, retry and resources', () => {
  it('refuses a timeout above the limit and writes one inside it', async () => {
    const h = mountStep('fetch')
    const timeout = byLabel(h.wrapper, 'Step timeout')
    await enter(timeout, '21601')
    expect(h.wrapper.text()).toContain('Enter a number between 1 and 21600.')
    expect(h.step('fetch').timeoutSeconds).toBeUndefined()
    await enter(timeout, '900')
    expect(h.step('fetch').timeoutSeconds).toBe(900)
    await enter(timeout, '')
    expect(h.step('fetch').timeoutSeconds).toBeUndefined()
  })

  it('turns retry on with a policy, edits it within its bounds and turns it off', async () => {
    const h = mountStep('fetch')
    const section = h.wrapper.find('[data-section="retry"]')
    await section.find('input[type="checkbox"]').setValue(true)
    expect(h.step('fetch').retry).toEqual({
      maxAttempts: 3,
      backoffSeconds: 60,
    })
    await enter(byLabel(section, 'Attempts'), '11')
    expect(section.text()).toContain('Enter a number between 1 and 10.')
    await enter(byLabel(section, 'Attempts'), '5')
    await enter(byLabel(section, 'Wait before the second attempt'), '0')
    expect(h.step('fetch').retry).toEqual({ maxAttempts: 5, backoffSeconds: 0 })
    await section.find('input[type="checkbox"]').setValue(false)
    expect(h.step('fetch').retry).toBeUndefined()
  })

  it('edits one resource limit and drops the block when the last one is cleared', async () => {
    const h = mountStep('geometry')
    const section = h.wrapper.find('[data-section="resources"]')
    await enter(byLabel(section, 'Memory'), '8193')
    expect(section.text()).toContain('Enter a number between 16 and 8192.')
    await enter(byLabel(section, 'Memory'), '512')
    await enter(byLabel(section, 'CPU time'), '120')
    expect(h.step('geometry').resources).toEqual({
      memoryMB: 512,
      cpuSeconds: 120,
    })
    await enter(byLabel(section, 'Memory'), '')
    await enter(byLabel(section, 'CPU time'), '')
    expect(h.step('geometry').resources).toBeUndefined()
  })

  it('shows the limits beside each field and ties them to it', () => {
    const h = mountStep('fetch')
    const timeout = byLabel(h.wrapper, 'Step timeout')
    const hint = h.wrapper.find(
      `#${CSS.escape(timeout.attributes('aria-describedby')!.split(' ')[0]!)}`,
    )
    expect(hint.text()).toContain('1 to 21600')
  })
})

describe('problems from validation', () => {
  const problems = (
    text: string,
    list: { path: string; message: string; line?: number }[],
  ) => mapProblems(loadFlow(text), list)

  it('shows a problem beside the input it names, tied to the field', () => {
    const h = mountStep('schema', {
      problems: problems(flowText, [
        {
          path: 'steps[1].with.records',
          line: 20,
          message: 'steps.fetch.outputs.rows is not an output of step fetch',
        },
      ]),
    })
    const chip = row(h, 'records').find('[data-testid="mapped-chip"]')
    const message = row(h, 'records').find('[id$="-error"]')
    expect(message.text()).toContain('is not an output of step fetch')
    expect(chip.attributes('aria-describedby')).toContain(
      message.attributes('id'),
    )
  })

  it('shows a problem beside the finally flag and the timeout', () => {
    const text = flowText.replace(
      '    uses: records.schema\n',
      '    uses: records.schema\n    finally: true\n    timeoutSeconds: 50000\n',
    )
    const h = mountStep(
      'schema',
      {
        problems: problems(text, [
          {
            path: 'steps[1].finally',
            message: 'finally must be true or false',
          },
          { path: 'steps[1].timeoutSeconds', message: 'timeout too long' },
        ]),
      },
      text,
    )
    expect(h.wrapper.find('[data-section="finally"]').text()).toContain(
      'finally must be true or false',
    )
    expect(h.wrapper.find('[data-section="limits"]').text()).toContain(
      'timeout too long',
    )
  })

  it('shows a condition problem on its row only', () => {
    const h = mountStep('write', {
      problems: problems(flowText, [
        {
          path: 'steps[3].when[0].field',
          message: 'unknown field distribution.nature',
        },
      ]),
    })
    expect(h.wrapper.find('[data-condition="Condition 1"]').text()).toContain(
      'unknown field distribution.nature',
    )
  })

  it('ignores problems of other steps', () => {
    const h = mountStep('write', {
      problems: problems(flowText, [
        { path: 'steps[1].with.records', message: 'belongs to schema' },
      ]),
    })
    expect(h.wrapper.text()).not.toContain('belongs to schema')
  })

  it('shows a problem of the whole step on top', () => {
    const h = mountStep('write', {
      problems: problems(flowText, [
        { path: 'steps[3]', message: 'step is unreachable' },
      ]),
    })
    expect(h.wrapper.text()).toContain('step is unreachable')
  })
})

describe('a flow the forms cannot edit', () => {
  it('says so and disables every control', () => {
    const h = mountStep(
      'fetch',
      {},
      flowText.replace('format: 1', 'format: 1\nanchors: &a [1]'),
    )
    expect(h.wrapper.text()).toContain('read-only')
    expect(h.wrapper.text()).toContain('YAML anchors')
    expect(h.wrapper.find('fieldset[disabled]').exists()).toBe(true)
  })

  it('says when the step is gone', () => {
    const h = mountStep('missing')
    expect(h.wrapper.text()).toContain('no step "missing"')
  })
})

describe('repeating a step for each item', () => {
  const section = (h: Harness) => h.wrapper.find('[data-section="forEach"]')

  it('turns it on with the first list that is available, and off again', async () => {
    const h = mountStep('schema')
    expect(section(h).find('select').exists()).toBe(false)
    await section(h).find('input[type="checkbox"]').setValue(true)
    expect(h.step('schema').forEach).toEqual({
      items: '${steps.fetch.outputs.records}',
      as: 'item',
    })
    expect(h.flow().graph.dependencies('schema')).toEqual(['fetch'])
    await section(h).find('input[type="checkbox"]').setValue(false)
    expect(h.step('schema').forEach).toBeUndefined()
    expect(h.text()).not.toContain('forEach')
  })

  it('offers only lists, and writes the list as a reference', async () => {
    const h = mountStep('schema')
    await section(h).find('input[type="checkbox"]').setValue(true)
    const list = byLabel(section(h), 'List')
    expect(optionValues(list)).toEqual([
      'steps.fetch.outputs.records',
      'params.feeds',
    ])
    await list.setValue('params.feeds')
    expect(h.step('schema').forEach).toMatchObject({ items: '${params.feeds}' })
  })

  it('names the item, and offers it to the inputs and conditions of the step', async () => {
    const h = mountStep('schema')
    await section(h).find('input[type="checkbox"]').setValue(true)
    await enter(byLabel(section(h), 'Name of the item'), 'record')
    expect(h.step('schema').forEach).toMatchObject({ as: 'record' })
    await openPicker(h, 'records')
    expect(offered(h, 'records')).toContain('record')
    expect(
      row(h, 'records')
        .findAll('[role="group"] > span > span.font-bold')
        .map((group) => group.text())[0],
    ).toBe('Item of the list')
  })

  it('shows what the document refuses beside the field', async () => {
    const h = mountStep('schema')
    await section(h).find('input[type="checkbox"]').setValue(true)
    await enter(byLabel(section(h), 'Name of the item'), 'steps')
    expect(section(h).text()).toContain('As must be a name')
    expect(h.step('schema').forEach).toMatchObject({ as: 'item' })
    await enter(byLabel(section(h), 'Items at the same time'), '4')
    await enter(byLabel(section(h), 'Longest list'), '30')
    expect(h.step('schema').forEach).toEqual({
      items: '${steps.fetch.outputs.records}',
      as: 'item',
      maxParallel: 4,
      maxItems: 30,
    })
    await enter(byLabel(section(h), 'Items at the same time'), '')
    expect(h.step('schema').forEach).not.toHaveProperty('maxParallel')
  })

  it('has no section on a finally step', () => {
    const h = mountStep(
      'write',
      {},
      flowText.replace('after: [schema]', 'finally: true'),
    )
    expect(section(h).exists()).toBe(false)
  })

  it('says why it cannot start when no earlier step has a list', async () => {
    const h = mountStep(
      'fetch',
      {},
      flowText.replace('  feeds:\n    type: list\n    default: [a, b]\n', ''),
    )
    await section(h).find('input[type="checkbox"]').setValue(true)
    expect(section(h).text()).toContain('No earlier step has a list output')
    expect(h.step('fetch').forEach).toBeUndefined()
  })
})
