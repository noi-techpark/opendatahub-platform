import { afterEach, describe, expect, it } from 'vitest'
import { loadFlow } from '../../../flowdoc/index.ts'
import FlowSettingsForm from './FlowSettingsForm.vue'
import { mapProblems } from './problems.ts'
import {
  byLabel,
  enter,
  flowText,
  harness,
  type Harness,
} from '../../../../test/forms.ts'

let current: Harness | undefined

afterEach(() => {
  current?.wrapper.unmount()
  current = undefined
})

function mountSettings(extra: Record<string, unknown> = {}, text = flowText) {
  current = harness(FlowSettingsForm, extra, text)
  return current
}

function params(h: Harness) {
  return h.definition().params as Record<string, Record<string, unknown>>
}

function button(h: Harness, text: string) {
  const found = h.wrapper.findAll('button').find((item) => item.text() === text)
  if (!found) {
    throw new Error(`No button ${text}`)
  }
  return found
}

describe('flow settings', () => {
  it('writes and clears the description', async () => {
    const h = mountSettings()
    await enter(byLabel(h.wrapper, 'Description'), 'Crawl and write.')
    expect(h.definition().description).toBe('Crawl and write.')
    await enter(byLabel(h.wrapper, 'Description'), '')
    expect(h.definition().description).toBeUndefined()
  })

  it('writes the kind of data a copy takes over and clears it', async () => {
    const h = mountSettings()
    await byLabel(h.wrapper, 'Kind of data').setValue('content')
    expect(h.definition().slice).toBe('content')
    await byLabel(h.wrapper, 'Kind of data').setValue('')
    expect(h.definition().slice).toBeUndefined()
  })

  it('writes concurrency inside its bounds and refuses the rest', async () => {
    const h = mountSettings()
    const steps = byLabel(h.wrapper, 'Steps at once')
    await enter(steps, '65')
    expect(h.wrapper.text()).toContain('Enter a number between 1 and 64.')
    expect(h.definition().concurrency).toBeUndefined()
    await enter(steps, '8')
    await enter(byLabel(h.wrapper, 'Runs at once'), '2')
    expect(h.definition().concurrency).toEqual({ runs: 2, steps: 8 })
    await enter(steps, '')
    await enter(byLabel(h.wrapper, 'Runs at once'), '')
    expect(h.definition().concurrency).toBeUndefined()
  })

  it('is read-only while the YAML cannot be edited', () => {
    const h = mountSettings(
      {},
      flowText.replace('format: 1', 'format: 1\nx: &a 1'),
    )
    expect(h.wrapper.text()).toContain('read-only')
    expect(h.wrapper.find('fieldset[disabled]').exists()).toBe(true)
  })

  it('shows a problem at the field it names', () => {
    const h = mountSettings({
      problems: mapProblems(loadFlow(flowText), [
        { path: 'concurrency.steps', message: 'steps is above 64' },
      ]),
    })
    const field = byLabel(h.wrapper, 'Steps at once')
    const message = h.wrapper.find(
      `#${CSS.escape(field.attributes('aria-describedby')!.split(' ').pop()!)}`,
    )
    expect(message.text()).toContain('steps is above 64')
    expect(field.attributes('aria-invalid')).toBe('true')
  })
})

describe('params', () => {
  it('lists the declared params with their type and default', () => {
    const h = mountSettings()
    expect(
      h.wrapper
        .findAll('[data-param]')
        .map((item) => item.attributes('data-param')),
    ).toEqual(['pageSize', 'feeds'])
    expect(
      (byLabel(h.wrapper, 'pageSize default').element as HTMLInputElement)
        .value,
    ).toBe('200')
  })

  it('adds a param with a type and no default', async () => {
    const h = mountSettings()
    await byLabel(h.wrapper, 'New param type').setValue('boolean')
    await enter(byLabel(h.wrapper, 'New param name'), 'dryRun')
    await button(h, 'Add param').trigger('click')
    expect(params(h).dryRun).toEqual({ type: 'boolean' })
  })

  it('refuses a name the engine would reject, with the reason', async () => {
    const h = mountSettings()
    await enter(byLabel(h.wrapper, 'New param name'), '9lives')
    await button(h, 'Add param').trigger('click')
    expect(h.wrapper.text()).toContain('A param name starts with a letter')
    expect(params(h)['9lives']).toBeUndefined()
  })

  it('sets a default of the declared type and refuses another', async () => {
    const h = mountSettings()
    const field = byLabel(h.wrapper, 'pageSize default')
    await enter(field, 'many')
    expect(h.wrapper.text()).toContain('Enter a whole number.')
    expect(params(h).pageSize!.default).toBe(200)
    await enter(field, '50')
    expect(params(h).pageSize!.default).toBe(50)
    await enter(field, '')
    expect(params(h).pageSize!.default).toBeUndefined()
  })

  it('writes the allowed values and refuses ones that leave the default out', async () => {
    const h = mountSettings()
    await enter(byLabel(h.wrapper, 'pageSize default'), '500')
    const choices = byLabel(h.wrapper, 'pageSize allowed values')
    await enter(choices, '100\n500')
    expect(params(h).pageSize!.enum).toEqual([100, 500])
    await enter(choices, '1\n2')
    expect(h.wrapper.text()).toContain('default is not one of the enum values')
    expect(params(h).pageSize!.enum).toEqual([100, 500])
  })

  it('keeps what was typed when the document refuses it', async () => {
    const h = mountSettings()
    const choices = byLabel(h.wrapper, 'pageSize allowed values')
    await enter(choices, '100\nabc')
    expect(h.wrapper.text()).toContain('Choice "abc": Enter a whole number.')
    expect((choices.element as HTMLTextAreaElement).value).toBe('100\nabc')
    expect(params(h).pageSize!.enum).toBeUndefined()
  })

  it('renames a param and the references to it', async () => {
    const h = mountSettings(
      {},
      flowText.replace(
        '      url: ${distribution.accessURL}',
        '      url: ${distribution.accessURL}\n      pageSize: ${params.pageSize}',
      ),
    )
    await enter(byLabel(h.wrapper, 'pageSize name'), 'size')
    expect(Object.keys(params(h))).toEqual(['size', 'feeds'])
    expect(h.text()).toContain('${params.size}')
    expect(h.text()).not.toContain('${params.pageSize}')
  })

  it('refuses a rename onto a name that exists', async () => {
    const h = mountSettings()
    await enter(byLabel(h.wrapper, 'pageSize name'), 'feeds')
    expect(h.wrapper.text()).toContain('already has a param "feeds"')
    expect(Object.keys(params(h))).toEqual(['pageSize', 'feeds'])
  })

  it('drops the default and the choices when the type changes', async () => {
    const h = mountSettings()
    await byLabel(h.wrapper, 'pageSize type').setValue('string')
    expect(params(h).pageSize).toEqual({
      type: 'string',
      description: 'Records per page.',
    })
  })

  it('removes a param', async () => {
    const h = mountSettings()
    await h.wrapper
      .find('button[aria-label="Remove param feeds"]')
      .trigger('click')
    expect(Object.keys(params(h))).toEqual(['pageSize'])
  })

  it('never offers a file as the type of a param', () => {
    const h = mountSettings()
    const options = byLabel(h.wrapper, 'pageSize type')
      .findAll('option')
      .map((option) => option.attributes('value'))
    expect(options).toEqual([
      'string',
      'integer',
      'number',
      'boolean',
      'list',
      'object',
    ])
  })
})
